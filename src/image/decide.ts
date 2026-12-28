import { CLASSES } from './net';

/** What stands on a board, from its upper left corner on. */
export interface Decision {
  /** A letter for each square, as FEN writes them, and a dot for an empty one. */
  pieces: string;
  /** The squares of which that is not certain. */
  unsure: number[];
  /** Whether so much of it is strange that other squares may be wrong as well. */
  isUnusual: boolean;
}

/** Unless every look at a square finds the piece at least this likely, somebody has to look as well. */
const CERTAIN = 0.85;
/** If a king is missing, it stands where it is this likely at least. On an empty board, none is. */
const LIKELY = 0.02;

/**
 * So many of each piece a side has at the beginning. In one of 600 positions out of games, there are
 * more of one. A net that does not know the pieces on a picture finds more of them all the time.
 */
const AT_FIRST = { K: 1, Q: 1, R: 2, B: 2, N: 2, P: 8 };
/** From so many squares on that are not certain, the net does not seem to know the pieces either. */
const SEVERAL = 3;

/**
 * Decides what stands on each square. Every look at the board has found how likely each class is
 * there, square by square. A chess player would not just take the likeliest one: no pawn stands at
 * the edge, and each side has one king. Wherever that changes something, it is not certain. Neither
 * is a hidden square, of which the net has not seen anything.
 */
export function decide(looks: Float32Array[], hidden: number[] = []): Decision {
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
  const isEmpty = squares.every(({ own }) => CLASSES[best(own)] === '.');
  for (const king of [CLASSES.indexOf('K'), CLASSES.indexOf('k')]) {
    const likely = squares.map(({ own }) => own[king]!);
    const likeliest = likely.indexOf(Math.max(...likely));
    squares.forEach(({ own }, square) => {
      if (square !== likeliest && best(own) === king) rule(square, king);
    });
    const { own } = squares[likeliest]!;
    if (best(own) !== king && own[king]! > LIKELY && !isEmpty) {
      own.fill(0);
      own[king] = 1;
      squares[likeliest]!.isChanged = true;
    }
  }
  const isCertain = (square: number, piece: number) =>
    looks.every((shares) => shares[square * CLASSES.length + piece]! >= CERTAIN);
  const pieces = squares.map(({ own }) => CLASSES[best(own)]!).join('');
  const unsure = squares.flatMap(({ own, isChanged }, square) =>
    isChanged || hidden.includes(square) || !isCertain(square, best(own)) ? [square] : [],
  );
  return { pieces, unsure, isUnusual: unsure.length >= SEVERAL || !canBeCommon(pieces) };
}

/** Whether each side has its king, and of no piece more than at the beginning of a game. */
function canBeCommon(pieces: string): boolean {
  return Object.entries(AT_FIRST).every(([piece, count]) =>
    [piece, piece.toLowerCase()].every((letter) => {
      const found = pieces.split(letter).length - 1;
      return found <= count && (piece !== 'K' || found === count);
    }),
  );
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b);
