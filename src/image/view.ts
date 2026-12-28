/**
 * Finds out which side sits at the bottom of the board. The signs along its edges tell, if there are
 * any, and the pawns and kings do so in nearly every position: they stand near their own side.
 */
import type { Color } from 'chessops/types';
import { readSign, SIGNS, SIGN, type Weights } from './net';
import { sample, type Picture } from './picture';

/** Who sits at the bottom, and whether that is certain. */
export interface View {
  below: Color;
  isSure: boolean;
}

/**
 * How much a pawn or a king speaks for its side sitting at the edge that is nearer to it: on the row
 * at the edge, on the one next to it and so on. These are logarithms of odds, so they can be added.
 * They come from 200,000 positions of the Lichess puzzle database.
 */
const HOME: Record<string, number[]> = { P: [0, 1, 0.8, 0.4], K: [2.4, 1.5, 0.6, 0.15] };
/** As much as a pawn on its first square speaks for a side, two signs do. */
const EACH_SIGN = 2;
/** So many signs have to fit at a place. Fewer may be a name or a clock that only looks like them. */
const ENOUGH = 2;
/** From here on it is certain. Below that, one of a thousand positions stands the wrong way. */
const CERTAIN = 3;

/** Where there may be signs, in squares from the upper left corner of the board. */
interface Place {
  /** The middle of the first one, and how large the part of the picture around it is. */
  x: number;
  y: number;
  size: number;
  /** Ranks go down, files go to the right. */
  isRank: boolean;
}

const places: Place[] = [
  // In the corners of the squares along the edges
  { x: 0.15, y: 0.17, size: 0.38, isRank: true },
  { x: 7.85, y: 0.17, size: 0.38, isRank: true },
  { x: 0.15, y: 7.83, size: 0.38, isRank: false },
  { x: 0.85, y: 7.83, size: 0.38, isRank: false },
  // Outside the board, near its edge or a bit further away
  ...[0.25, 0.45].flatMap((away): Place[] => [
    { x: -away, y: 0.5, size: 0.55, isRank: true },
    { x: 8 + away, y: 0.5, size: 0.55, isRank: true },
    { x: 0.5, y: 8 + away, size: 0.55, isRank: false },
    { x: 0.5, y: -away, size: 0.55, isRank: false },
  ]),
];

/**
 * Takes a board that fills a picture but for a margin as wide as a square, and what stands on it: a
 * letter for each square from the upper left one on, as FEN writes them.
 */
export function viewOf(picture: Picture, pieces: string, weights: Weights): View {
  const signs = places
    .map((place) => signsAt(picture, place, weights))
    .filter((fit) => Math.abs(fit) >= ENOUGH);
  // Positive numbers speak for White.
  const speaks = byPieces(pieces) + EACH_SIGN * signs.reduce((sum, fit) => sum + fit, 0);
  return { below: speaks < 0 ? 'black' : 'white', isSure: Math.abs(speaks) >= CERTAIN };
}

function byPieces(pieces: string): number {
  let sum = 0;
  [...pieces].forEach((piece, place) => {
    const home = HOME[piece.toUpperCase()];
    if (!home) return;
    const row = Math.floor(place / 8);
    const isWhite = piece === piece.toUpperCase();
    const speaks = row < 4 ? -home[row]! : home[7 - row]!;
    sum += isWhite ? speaks : -speaks;
  });
  return sum;
}

/** How many of eight signs fit White at the bottom, less those that fit Black. */
function signsAt(picture: Picture, place: Place, weights: Weights): number {
  const square = picture.width / 10;
  const size = place.size * square;
  let fit = 0;
  for (let i = 0; i < 8; i++) {
    const [x, y] = place.isRank ? [place.x, place.y + i] : [place.x + i, place.y];
    const part = {
      x: (1 + x) * square - size / 2,
      y: (1 + y) * square - size / 2,
      width: size,
      height: size,
    };
    const { data } = sample(picture, part, SIGN, SIGN);
    const shares = readSign(data, weights);
    const signs = place.isRank ? '87654321' : 'abcdefgh';
    const share = (sign: string) => shares[SIGNS.indexOf(sign)]!;
    fit += share(signs[i]!) - share(signs[7 - i]!);
  }
  return fit;
}
