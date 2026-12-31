import type { NormalMove } from 'chessops/types';
import { moveEquals } from 'chessops/util';
import type { Line } from '../board/line';
import { chance } from '../engine/chance';
import type { Finding } from '../engine/engine';
import { balance, ENOUGH } from './material';
import { steps, type Step } from './steps';

/** What a wrong move costs. How much it is, the app does not say. */
export type Cost = 'mate' | 'material' | 'missed' | 'worse';

/** What follows a wrong move, on the board and in words. */
export interface Aftermath {
  /** The game up to the wrong move. After it come the best reply and how it may go on. */
  line: Line;
  /** What the wrong move costs. Open if only an earlier position can tell. */
  cost?: Cost;
}

/**
 * A mate that takes more moves than this is too far away. The board does not play it to its end, and
 * no reason speaks of it.
 */
export const LONGEST_MATE = 5;

/** A mate of the opponent that takes no longer still weighs as much as a queen. */
export const LATE_MATE = 8;

/** What only falls after so many half-moves is too uncertain. So the board stops there as well. */
const CERTAIN = 6;

/** In the middle of an exchange it goes on, but after so many half-moves it stops in any case. */
const LONGEST = 10;

/** Material counts once so many half-moves follow in which nothing is taken or promoted. */
const QUIET = 4;

/** From so many points of a hundred on, a lower chance to win makes a position worse. */
const WORSE = 5;

/**
 * How long the board shows each step of it before it goes on by itself, in milliseconds: the wrong
 * move, the reply and what may follow it, the solution, and something new to read next to them.
 */
export const pauses = { wrong: 1000, reply: 1200, solution: 1200, reading: 3000 };

/**
 * What follows a wrong move. For that it takes what the engine has found in the position after it,
 * and for some moves also what it has found where the line begins: at the start of the puzzle, or in
 * a game before the last move of the opponent.
 */
export function aftermath(wrong: Line, finding: Finding, start?: Finding): Aftermath {
  const { score, moves } = finding;
  const line = wrong.followedBy(moves);
  const mate = 'mate' in score ? score.mate : 0;
  if (mate > 0 && endsInMate(line, finding)) return { line, cost: 'mate' };
  // Whoever gives mate in the end loses nothing, whatever is taken on the way.
  const losses = mate < 0 ? undefined : lossesUntilQuiet(line);
  const certain = Math.min(CERTAIN, losses?.length ?? CERTAIN);
  const material = losses?.slice(certain - 1).every((loss) => loss >= ENOUGH);
  const compared = () => {
    if (!start) return undefined;
    const player = wrong.back().position.turn;
    const atStart = chance(start.score);
    const before = wrong.first().position.turn === player ? atStart : 100 - atStart;
    // After the wrong move it is the opponent's turn.
    return before - (100 - chance(score)) < WORSE ? 'missed' : 'worse';
  };
  const cost = material ? 'material' : compared();
  return { line: wrong.followedBy(moves.slice(0, lengthToShow(line, certain, cost))), cost };
}

/** The line with what the engine has found after it, as far as the board plays that. */
export function continuation(line: Line, finding: Finding): Line {
  const all = line.followedBy(finding.moves);
  if (endsInMate(all, finding)) return all;
  return line.followedBy(finding.moves.slice(0, lengthToShow(all, CERTAIN)));
}

/**
 * How it goes on after a wrong move may lead to what the player has yet to find: one of their moves
 * in the solution, or a mate that was already there. The line then ends before that.
 */
export function withoutSolution(line: Line, solution: Line): Line {
  const toFind = solution.rest.filter((_, i) => i % 2 === 0);
  const isToFind = (move: NormalMove) =>
    toFind.some((other) => moveEquals(other, move)) || solution.play(move).position.isCheckmate();
  const { rest } = line;
  // Every other move is the opponent's, beginning with the reply.
  const end = rest.findIndex((move, i) => i % 2 === 1 && isToFind(move));
  return end < 0 ? line : line.withoutRest().followedBy(rest.slice(0, end));
}

/** Whether the engine has found a mate for either side, near enough to play it to its end. */
export const endsInMate = (line: Line, { score }: Finding): boolean =>
  'mate' in score && Math.abs(score.mate) <= LONGEST_MATE && line.last().position.isCheckmate();

/**
 * How many half-moves the board shows if it takes at least so many. It never stops in the middle of
 * an exchange, unless that goes on for too long. If only a chance was missed, it does not stop
 * either where material is missing that comes back soon.
 */
function lengthToShow(line: Line, atLeast: number, cost?: Cost): number {
  const next = course(line);
  const ends = next
    .map((_, i) => i + 1)
    .filter((count) => count >= atLeast && count <= LONGEST && !next[count]?.loud);
  const [first = LONGEST] = ends;
  if (cost !== 'missed') return first;
  return ends.find((count) => next[count - 1]!.loss < ENOUGH) ?? first;
}

/**
 * How much the player has lost since before the wrong move, in pawns: after the reply and after
 * every half-move that follows, until nothing is taken or promoted for a while. There is no such
 * point if the line ends before.
 */
export function lossesUntilQuiet(wrong: Line): number[] | undefined {
  const length = lengthUntilQuiet(wrong);
  if (length === undefined) return undefined;
  return course(wrong)
    .slice(0, length)
    .map(({ loss }) => loss);
}

/** Whether more than so many pawns are missing at the end, or for a while before that. */
export function losesMoreThan(pawns: number, wrong: Line): boolean {
  const isMore = course(wrong).map(({ loss }) => loss > pawns);
  return isMore.some((_, i) => isMore.slice(i, i + QUIET).every(Boolean));
}

/** How many half-moves follow until that point, at least one. */
export function lengthUntilQuiet(line: Line): number | undefined {
  const loud = steps(line).map(isLoud);
  if (line.last().position.isEnd()) loud.push(...Array<boolean>(QUIET).fill(false));
  const quiet = loud.findIndex((_, i) => !loud.slice(i, i + QUIET).includes(true));
  if (quiet < 0 || quiet + QUIET > loud.length) return undefined;
  return Math.max(1, quiet);
}

/**
 * What happens in each half-move after the wrong move: whether something is taken or promoted, and
 * how much the player has lost by then since before the wrong move, in pawns.
 */
function course(wrong: Line): { loud: boolean; loss: number }[] {
  const { position: before } = wrong.back();
  return steps(wrong).map((step) => ({
    loud: isLoud(step),
    loss: balance(before, before.turn) - balance(step.after, before.turn),
  }));
}

/** Whether something is taken or promoted. */
const isLoud = ({ taken, promotion }: Step): boolean => taken !== undefined || !!promotion;
