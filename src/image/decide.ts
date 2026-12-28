import { CLASSES } from './net';

/** What stands on a board, from its upper left corner on. */
export interface Decision {
  /** A letter for each square, as FEN writes them, and a dot for an empty one. */
  pieces: string;
  /** The squares of which that is not certain. */
  unsure: number[];
}

/** Unless every look at a square finds the piece at least this likely, somebody has to look as well. */
const CERTAIN = 0.85;
/** If a king is missing, it stands where it is this likely at least. */
const LIKELY = 0.02;

/**
 * Decides what stands on each square. Every look at the board has found how likely each class is
 * there, square by square. A chess player would not just take the likeliest one: no pawn stands at
 * the edge, and each side has one king. Wherever that changes something, it is not certain.
 */
export function decide(looks: Float32Array[]): Decision {
  const squares = Array.from({ length: 64 }, (_, square) => {
    const own = new Float32Array(CLASSES.length).map(
      (_, piece) =>
        sum(looks.map((shares) => shares[square * CLASSES.length + piece]!)) / looks.length,
    );
    return { own, isChanged: false };
  });
  const best = (own: Float32Array) => own.indexOf(Math.max(...own));
  const rule = (square: number, piece: number) => {
    const { own } = squares[square]!;
    if (best(own) === piece) squares[square]!.isChanged = true;
    own[piece] = 0;
  };
  for (const pawn of [CLASSES.indexOf('P'), CLASSES.indexOf('p')]) {
    for (let file = 0; file < 8; file++) {
      rule(file, pawn);
      rule(56 + file, pawn);
    }
  }
  for (const king of [CLASSES.indexOf('K'), CLASSES.indexOf('k')]) {
    const likely = squares.map(({ own }) => own[king]!);
    const likeliest = likely.indexOf(Math.max(...likely));
    squares.forEach(({ own }, square) => {
      if (square !== likeliest && best(own) === king) rule(square, king);
    });
    const { own } = squares[likeliest]!;
    if (best(own) !== king && own[king]! > LIKELY) {
      own.fill(0);
      own[king] = 1;
      squares[likeliest]!.isChanged = true;
    }
  }
  const isCertain = (square: number, piece: number) =>
    looks.every((shares) => shares[square * CLASSES.length + piece]! >= CERTAIN);
  return {
    pieces: squares.map(({ own }) => CLASSES[best(own)]!).join(''),
    unsure: squares.flatMap(({ own, isChanged }, square) =>
      isChanged || !isCertain(square, best(own)) ? [square] : [],
    ),
  };
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b);
