import { INITIAL_FEN } from 'chessops/fen';
import type { Color, NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import { play } from '../why/play.test-support';

/** A game from Lichess, and what Lichess says about it, as in `cases.json`. */
export interface Case {
  /** The id of the game. Nothing in here says who has played it. */
  game: string;
  /** All of its moves, like "e2e4 e7e5". */
  moves: string;
  /**
   * What Lichess has found after each of them, for White: hundredths of a pawn like "-31", or in how
   * many moves somebody gives mate, like "#4".
   */
  found: string;
  /**
   * After how many half-moves somebody has made the best move, wherever that matters. Lichess never
   * counts it, however much worse the position looks after it. But it only names its best move where
   * it has counted another one. Everywhere else, the engine of the app was asked.
   */
  firstChoices: number[];
  /** After how many half-moves these begin. */
  phases: { middlegame?: number; endgame?: number };
  white: Judged;
  black: Judged;
}

interface Judged {
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  /** In whole numbers, as everywhere at Lichess. */
  accuracy: { game: number; opening?: number; middlegame?: number; endgame?: number };
}

export const lineOf = ({ moves }: Case): Line => play(INITIAL_FEN, moves).first();

/** What the app would know about a position in this game. A question mark is what nobody has found. */
export function foundIn({
  found,
  firstChoices,
  moves,
}: Pick<Case, 'found' | 'firstChoices' | 'moves'>): (line: Line) => Finding | undefined {
  const scores = found.split(' ').map((one) => (one === '?' ? undefined : readScore(one)));
  const played = moves.split(' ').map((uci) => parseUci(uci) as NormalMove);
  return ({ ply, position }) => {
    const score = scores[ply - 1];
    if (!score) return undefined;
    return {
      score: position.turn === 'white' ? score : seenByOther(score),
      moves: firstChoices.includes(ply) ? [played[ply]!] : [],
    };
  };
}

export const readScore = (found: string): Score =>
  found.startsWith('#') ? { mate: Number(found.slice(1)) } : { cp: Number(found) };

const seenByOther = (score: Score): Score =>
  'mate' in score ? { mate: -score.mate } : { cp: -score.cp };

export const sides: Color[] = ['white', 'black'];
