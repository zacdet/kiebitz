import { moveEquals } from 'chessops/util';
import { WINNING } from '../analysis/wording';
import type { Line } from '../board/line';
import { chance } from '../engine/chance';
import type { Finding, Score } from '../engine/engine';
import { endOnBoard } from '../game/end';
import { lossesUntilQuiet } from '../why/aftermath';
import type { Look } from '../why/game';
import { chanceFor } from './chance';

/** What the app knows about a move in a game once the engine has looked at it. */
export interface Checked {
  isBlunder: boolean;
  /** How many of a hundred winning chances it gives away, compared with the best move. */
  points: number;
}

/** From so many points on, a move is a blunder in any case, also if it only misses a clear win. */
const MANY = 15;

/** A piece that is gone for fewer points than that was a good sacrifice. */
const SOME = 5;

/** What a piece is worth at least, in pawns. */
const PIECE = 3;

/** Above so many winning chances, or below as many for the other side, a game is decided. */
const DECIDED = 90;

/** A move that gives away no more points than that is about as good as the best one. */
const FEW = 4;

/**
 * Whether the last move of a line is a blunder for a player of this strength. The look says what the
 * engine has found before and after it. If the game is over then, only the board counts.
 */
export function check(move: Line, { before, after }: Look, strength: number): Checked {
  const played = move.withoutRest();
  const end = endOnBoard(played);
  const chances = chanceFor(before.score, strength);
  const left = end ? (end.winner ? 100 : 50) : 100 - chanceFor(after!.score, strength);
  const points = chances - left;
  const isDecided = Math.min(chances, left) > DECIDED || Math.max(chances, left) < 100 - DECIDED;
  // If there is only one move, it is the first choice as well.
  if (isDecided || isFirstChoice(played, before)) return { isBlunder: false, points };
  // The weaker the player, the less a win is worth. But a draw throws it away all the same.
  if (end) return { isBlunder: !end.winner && (points >= MANY || isWon(before.score)), points };
  // If the opponent could give mate before, too, the game was decided.
  const letsMate = isMate(after!.score);
  const givesPiece = points >= SOME && lossAfter(played, after!) >= PIECE;
  return { isBlunder: points >= MANY || letsMate || givesPiece, points };
}

/**
 * Whether the last move of a line is good enough for a player who looks for something better than a
 * blunder. It needs the same look as `check`. No blunder costs so little.
 */
export const isGood = (move: Line, look: Look, strength: number): boolean =>
  isFirstChoice(move.withoutRest(), look.before) || check(move, look, strength).points <= FEW;

/** Whether the analysis board would say that the side to move is winning. */
const isWon = (score: Score): boolean => chance(score) >= WINNING;

/** Castling can be written in two ways, and a line has only one of them. */
function isFirstChoice(move: Line, { moves }: Finding): boolean {
  const first = move.back().play(moves[0]!).lastMove;
  // There is none if the game has just begun and the first choice is against the rules.
  return !!first && moveEquals(first, move.lastMove!);
}

/** What the move has lost by the first quiet point after the reply, in pawns. */
const lossAfter = (move: Line, { moves }: Finding): number =>
  lossesUntilQuiet(move.followedBy(moves))?.at(-1) ?? 0;

const isMate = (score: Score): boolean => 'mate' in score && score.mate > 0;
