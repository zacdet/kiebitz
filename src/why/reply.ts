import type { NormalMove } from 'chessops/types';
import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import { balance, ENOUGH } from './material';
import { steps, type Step } from './steps';

/** What a wrong move costs. How much it is, the app does not say. */
export type Cost = 'mate' | 'material' | 'missed' | 'worse';

/** What the board shows after a wrong move. */
export interface Reply {
  /** The game up to the wrong move. After it come the best reply and how it may go on. */
  line: Line;
  /** What the wrong move costs. Open if only the start of the puzzle can tell. */
  cost?: Cost;
}

/** The board plays a mate to its end if it takes no more moves than this. */
const LONGEST_MATE = 5;

/** Otherwise it shows no more half-moves than this. What only falls after them is too uncertain. */
const SHOWN = 6;

/** Material counts once so many half-moves follow in which nothing is taken or promoted. */
const QUIET = 4;

/** From so many points of a hundred on, a lower chance to win makes a position worse. */
const WORSE = 5;

/**
 * What follows a wrong move. For that it takes what the engine has found in the position after it,
 * and for some moves also what it has found at the start of the puzzle.
 */
export function replyTo(wrong: Line, { score, moves }: Finding, start?: Finding): Reply {
  const line = follow(wrong, moves);
  const mate = 'mate' in score ? score.mate : 0;
  if (mate > 0 && mate <= LONGEST_MATE && line.last().position.isCheckmate()) {
    return { line, cost: 'mate' };
  }
  // Whoever gives mate in the end loses nothing, whatever is taken on the way.
  const losses = mate < 0 ? undefined : lossesUntilQuiet(line);
  const shown = Math.min(SHOWN, losses?.length ?? SHOWN);
  const material = losses?.slice(shown - 1).every((loss) => loss >= ENOUGH);
  const compared = () => {
    if (!start) return undefined;
    const player = wrong.back().position.turn;
    const atStart = chance(start.score);
    const before = wrong.first().position.turn === player ? atStart : 100 - atStart;
    // After the wrong move it is the opponent's turn.
    return before - (100 - chance(score)) < WORSE ? 'missed' : 'worse';
  };
  return {
    line: follow(wrong, moves.slice(0, shown)),
    cost: material ? 'material' : compared(),
  };
}

/**
 * How much the player has lost since before the wrong move, in pawns: after the reply and after
 * every half-move that follows, until nothing is taken or promoted for a while. There is no such
 * point if the line ends before.
 */
export function lossesUntilQuiet(wrong: Line): number[] | undefined {
  const next = steps(wrong);
  const loud = next.map(({ taken, promotion }) => taken !== undefined || !!promotion);
  if (wrong.last().position.isEnd()) loud.push(...Array<boolean>(QUIET).fill(false));
  const quiet = loud.findIndex((_, i) => !loud.slice(i, i + QUIET).includes(true));
  if (quiet < 0 || quiet + QUIET > loud.length) return undefined;
  const { position: before } = wrong.back();
  const loss = ({ after }: Step) => balance(before, before.turn) - balance(after, before.turn);
  return next.slice(0, Math.max(1, quiet)).map(loss);
}

/**
 * How likely the side to move wins, from 0 to 100, the way Lichess calculates it:
 * https://lichess.org/page/accuracy
 */
function chance(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}

/** The line with these moves after the point on the board, which stays the same. */
export function follow(line: Line, moves: NormalMove[]): Line {
  let end = line;
  for (const move of moves) end = end.play(move);
  let back = end;
  while (back.ply > line.ply) back = back.back();
  return back;
}
