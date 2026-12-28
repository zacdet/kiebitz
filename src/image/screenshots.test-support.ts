/** For tests: the pictures that `pnpm screenshots` has drawn, and how well the app reads them. */
import { readFileSync } from 'node:fs';
import { readPng, type WholePicture } from '../../scripts/png';
import { readWeights } from './net';
import { readPicture, type Reading } from './read';

/** What there is to see on one of the pictures. */
export interface Screenshot {
  file: string;
  kind: string;
  /** The name of the set of pieces. */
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

const file = readFileSync('src/image/recogniser.bin');

export const weights = readWeights(new Uint8Array(file).buffer);

/**
 * How well a picture has been read. Where something is wrong, it may still be noticed: every wrong
 * square asks, the app says that it is not sure who sits at the bottom, or that it finds no board.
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
  const isNoticed = wrong.every((square) => reading.unsure.includes(square));
  return isNoticed && (!isTurned || !reading.isViewSure) ? 'noticed' : 'missed';
}

/** What stands on each square, from a8 on. */
const lettersOf = (fen: string): string[] => [
  ...fen.replaceAll('/', '').replace(/\d/g, (count) => '.'.repeat(+count)),
];

/** Reads one half of the pictures, and says which of them came out how. */
export function judgeHalf(half: 'first' | 'second'): Record<ReturnType<typeof judge>, string[]> {
  const judged = { right: [], noticed: [], missed: [] } as ReturnType<typeof judgeHalf>;
  for (const shot of screenshots.filter(({ file }) => file.startsWith(half))) {
    judged[judge(shot, readPicture(open(shot), weights))].push(shot.file);
  }
  return judged;
}
