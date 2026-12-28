import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import { balance, ENOUGH } from './material';
import { steps } from './steps';

/** What a wrong move costs. How much it is, the app does not say. */
export type Cost = 'mate' | 'material' | 'missed' | 'worse';

/** What follows a wrong move, on the board and in words. */
export interface Aftermath {
  /** The game up to the wrong move. After it come the best reply and how it may go on. */
  line: Line;
  /** What the wrong move costs. Open if only the start of the puzzle can tell. */
  cost?: Cost;
}

/**
 * A mate that takes more moves than this is too far away. The board does not play it to its end, and
 * no reason speaks of it.
 */
export const LONGEST_MATE = 5;

/** What only falls after so many half-moves is too uncertain. So the board stops there as well. */
const CERTAIN = 6;

/** In the middle of an exchange it goes on, but after so many half-moves it stops in any case. */
const LONGEST = 10;

/** Material counts once so many half-moves follow in which nothing is taken or promoted. */
const QUIET = 4;

/** From so many points of a hundred on, a lower chance to win makes a position worse. */
const WORSE = 5;

/**
 * What follows a wrong move. For that it takes what the engine has found in the position after it,
 * and for some moves also what it has found at the start of the puzzle.
 */
export function aftermath(wrong: Line, { score, moves }: Finding, start?: Finding): Aftermath {
  const line = wrong.followedBy(moves);
  const mate = 'mate' in score ? score.mate : 0;
  if (mate > 0 && mate <= LONGEST_MATE && line.last().position.isCheckmate()) {
    return { line, cost: 'mate' };
  }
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

/** How many half-moves follow until that point, at least one. */
export function lengthUntilQuiet(line: Line): number | undefined {
  const loud = steps(line).map(({ taken, promotion }) => taken !== undefined || !!promotion);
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
  return steps(wrong).map(({ taken, promotion, after }) => ({
    loud: taken !== undefined || !!promotion,
    loss: balance(before, before.turn) - balance(after, before.turn),
  }));
}

/**
 * How likely the side to move wins, from 0 to 100, the way Lichess calculates it:
 * https://lichess.org/page/accuracy
 */
function chance(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}
