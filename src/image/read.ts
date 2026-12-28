import type { Color, Square } from 'chessops/types';
import { decide } from './decide';
import { boardIn, findBoards } from './find-board';
import { hiddenSquares } from './hidden';
import { asFen } from './letters';
import { CLASSES, classify, TILE, type Weights } from './net';
import { fromPoints, sample, type Area, type Picture } from './picture';
import { viewOf } from './view';

/** What there is on a picture. */
export type Found =
  | { kind: 'none' }
  /** The app does not choose one of them by itself. */
  | { kind: 'several'; boards: Area[] }
  | CloseUp;

/** A board, and all that one needs to read it. The picture itself is not among that. */
export interface CloseUp {
  kind: 'one';
  /** Where it is on the picture. */
  board: Area;
  /** Its points, with a margin around it that is as wide as a square, because of the signs there. */
  points: Float32Array<ArrayBuffer>;
  /** The places of the squares that one cannot see. */
  hidden: number[];
}

/** What the app has read from a picture. */
export type Reading =
  | Exclude<Found, CloseUp>
  | {
      kind: 'board';
      /** Where it is on the picture. */
      board: Area;
      /** Which pieces stand where, as a FEN begins. */
      fen: string;
      /** The squares of which that is not certain. */
      unsure: Square[];
      /** Whether so much of it is strange that other squares may be wrong as well. */
      isUnusual: boolean;
      /** Who sits at the bottom of the picture, and whether that is certain. */
      below: Color;
      isViewSure: boolean;
    };

/** So many points a square gets, before the net takes half as many. */
const FINE = 2 * TILE;

/** If a single square is less clear than that at first sight, the net looks at the board again. */
const CLEAR = 0.93;
/** Then the board is a bit larger or smaller, and somewhere else. All that is in squares. */
const LOOKS = [
  { x: 0, y: 0, size: 8 },
  { x: 0.02, y: 0.015, size: 7.96 },
  { x: -0.02, y: -0.015, size: 8.04 },
];

/** If more squares than that are not certain, something else is on them, such as numbers. */
const HALF = 32;

/** Finds the board on a picture. If somebody has drawn a frame around it, it is there. */
export function findBoard(picture: Picture, frame?: Area): Found {
  if (frame) return closeUp(picture, boardIn(picture, frame));
  const boards = findBoards(picture);
  if (boards.length > 1) return { kind: 'several', boards };
  const [board] = boards;
  return board ? closeUp(picture, board) : { kind: 'none' };
}

function closeUp(picture: Picture, board: Area): CloseUp {
  const [across, down] = [board.width / 8, board.height / 8];
  const wide = {
    x: board.x - across,
    y: board.y - down,
    width: 10 * across,
    height: 10 * down,
  };
  const near = sample(picture, wide, 10 * FINE, 10 * FINE);
  return { kind: 'one', board, points: near.data, hidden: hiddenSquares(picture, board, near) };
}

/** Reads the position on a board. */
export function readBoard({ board, points, hidden }: CloseUp, weights: Weights): Reading {
  const near = fromPoints(points, 10 * FINE);
  const looks: Float32Array[] = [];
  for (const { x, y, size } of LOOKS) {
    const side = size * FINE;
    const inside = { x: (1 + x) * FINE, y: (1 + y) * FINE, width: side, height: side };
    const shares = classify(sample(near, inside, 8 * TILE, 8 * TILE).data, weights);
    looks.push(shares);
    if (looks.length === 1 && isClear(shares)) break;
  }
  const { pieces, unsure, isUnusual } = decide(looks, hidden);
  // Where not a single piece stands, or hardly anything is certain, it is just a pattern.
  if (/^\.*$/.test(pieces) || unsure.length > HALF) return { kind: 'none' };
  const { below, isSure: isViewSure } = viewOf(near, pieces, weights);
  // Up to here, squares are counted from the upper left corner of the picture. That is a8 or h1.
  const isTurned = below === 'black';
  return {
    kind: 'board',
    board,
    fen: asFen(isTurned ? [...pieces].reverse() : [...pieces]),
    unsure: unsure.map((place) => (isTurned ? 63 - place : place) ^ 56),
    isUnusual,
    below,
    isViewSure,
  };
}

function isClear(shares: Float32Array): boolean {
  for (let square = 0; square < shares.length; square += CLASSES.length) {
    if (Math.max(...shares.subarray(square, square + CLASSES.length)) < CLEAR) return false;
  }
  return true;
}
