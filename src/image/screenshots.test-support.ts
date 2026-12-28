/** For tests: the pictures that `pnpm screenshots` has drawn, and how well the app reads them. */
import { readFileSync } from 'node:fs';
import { readPng, type WholePicture } from '../../scripts/png';
import { lettersOf } from './letters';
import { readWeights } from './net';
import type { Area, Picture } from './picture';
import { findBoard, readBoard, type Reading } from './read';

/** What there is to see on one of the pictures. */
export interface Screenshot {
  file: string;
  kind: string;
  /** The name of the set of pieces. With two boards there may be two, and a comma between them. */
  pieces?: string;
  /** Which pieces stand where, as a FEN begins. Missing where there is no board, or more than one. */
  fen?: string;
  blackBelow?: boolean;
  /** Where the board begins on the left and at the top, and how wide it is, in points. */
  board?: number[];
}

const FOLDER = 'src/image/screenshots';

export const screenshots: Screenshot[] = JSON.parse(readFileSync(`${FOLDER}/list.json`, 'utf8'));

/** The one that is called like this, such as "first/light-1". */
export const named = (name: string): Screenshot =>
  screenshots.find(({ file }) => file === `${name}.png`)!;

/** Where the file is, seen from the root of the repository. */
export const pathOf = ({ file }: Screenshot): string => `${FOLDER}/${file}`;

export const open = (shot: Screenshot): WholePicture => readPng(readFileSync(pathOf(shot)));

/**
 * The same picture, but on some squares there is what stands on others of the same colour. With half
 * the strength, one sees both at once. White has to sit at the bottom.
 */
export function withCopies(
  shot: Screenshot,
  squares: Record<string, string>,
  strength = 1,
): WholePicture {
  const picture = open(shot);
  const before = picture.data.slice();
  const [left, top, width] = shot.board as [number, number, number];
  const size = Math.floor(width / 8);
  const begin = (square: string) => {
    const [file, rank] = [square.charCodeAt(0) - 97, Number(square[1])];
    const [x, y] = [left + (file * width) / 8, top + ((8 - rank) * width) / 8].map(Math.round);
    return (y! * picture.width + x!) * 4;
  };
  for (const [to, from] of Object.entries(squares)) {
    for (let line = 0; line < size; line++) {
      for (let i = 0; i < size * 4; i++) {
        const at = line * picture.width * 4 + i;
        const [own, other] = [before[begin(to) + at]!, before[begin(from) + at]!];
        picture.data[begin(to) + at] = own * (1 - strength) + other * strength;
      }
    }
  }
  return picture;
}

const file = readFileSync('src/image/recogniser.bin');

export const weights = readWeights(new Uint8Array(file).buffer);

/** Does the same as the two workers of the app do one after the other. */
export function readPicture(picture: Picture, frame?: Area): Reading {
  const found = findBoard(picture, frame);
  return found.kind === 'one' ? readBoard(found, weights) : found;
}

/**
 * How well a picture has been read. Where something is wrong, it may still be noticed: every wrong
 * square asks, the app says that all of the board looks strange, that it is not sure who sits at the
 * bottom, or that it finds no board.
 */
export function judge(shot: Screenshot, reading: Reading): 'right' | 'noticed' | 'missed' {
  if (shot.fen === undefined) {
    return reading.kind === (shot.kind === 'two' ? 'several' : 'none') ? 'right' : 'missed';
  }
  if (reading.kind !== 'board') return 'noticed';
  const isTurned = (reading.below === 'black') !== shot.blackBelow;
  const [read, there] = [reading.fen, shot.fen].map(lettersOf) as [string[], string[]];
  if (isTurned) there.reverse();
  const wrong = read.flatMap((letter, place) => (letter === there[place] ? [] : [place ^ 56]));
  if (!isTurned && !wrong.length) return 'right';
  const isNoticed = reading.isUnusual || wrong.every((square) => reading.unsure.includes(square));
  return isNoticed && (!isTurned || !reading.isViewSure) ? 'noticed' : 'missed';
}

/** Reads one half of the pictures, and says which of them came out how. */
export function judgeHalf(
  half: 'first' | 'second',
): Record<ReturnType<typeof judge>, Screenshot[]> {
  const judged = { right: [], noticed: [], missed: [] } as ReturnType<typeof judgeHalf>;
  for (const shot of screenshots.filter(({ file }) => file.startsWith(half))) {
    judged[judge(shot, readPicture(open(shot)))].push(shot);
  }
  return judged;
}
