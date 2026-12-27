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

/** From so many points of a hundred on, a lower chance to win makes a position worse. */
const WORSE = 5;

/** The board shows no more half-moves than this, unless they end in mate. */
const SHOWN = 6;

/** Material counts once so many half-moves follow in which nothing is taken or promoted. */
const QUIET = 4;

/**
 * What follows a wrong move. For that it takes what the engine has found in the position after it,
 * and for some moves also what it has found at the start of the puzzle.
 */
export function replyTo(wrong: Line, { score, moves }: Finding, start?: Finding): Reply {
  const line = follow(wrong, moves);
  const mate = 'mate' in score ? score.mate : 0;
  if (mate > 0 && mate <= 5 && line.last().position.isCheckmate()) return { line, cost: 'mate' };

  // Whoever gives mate in the end loses nothing, whatever is taken on the way.
  const quiet = mate < 0 ? undefined : firstQuiet(line);
  // The reply is always shown, even if it changes nothing.
  const end = Math.max(1, quiet ?? Infinity);
  const shown = Math.min(SHOWN, end);
  const { position: before } = wrong.back();
  const loses = ({ after }: Step) =>
    balance(before, before.turn) - balance(after, before.turn) >= ENOUGH;
  // What only falls after the moves that are shown is too uncertain.
  const material =
    end < Infinity &&
    steps(line)
      .slice(shown - 1, end)
      .every(loses);
  const compared = () => {
    if (!start) return undefined;
    const atStart = chance(start.score);
    const same = wrong.first().position.turn === before.turn;
    // After the wrong move it is the opponent's turn.
    const lost = (same ? atStart : 100 - atStart) - (100 - chance(score));
    return lost < WORSE ? 'missed' : 'worse';
  };
  return {
    line: follow(wrong, moves.slice(0, shown)),
    cost: material ? 'material' : compared(),
  };
}

/**
 * How likely the side to move wins, from 0 to 100, the way Lichess calculates it:
 * https://lichess.org/page/accuracy
 */
function chance(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}

/** After how many half-moves of a line nothing is taken or promoted for a while. */
function firstQuiet(line: Line): number | undefined {
  const loud = steps(line).map(({ taken, promotion }) => taken !== undefined || !!promotion);
  if (line.last().position.isEnd()) loud.push(...Array<boolean>(QUIET).fill(false));
  const quiet = loud.findIndex((_, i) => !loud.slice(i, i + QUIET).includes(true));
  return quiet >= 0 && quiet + QUIET <= loud.length ? quiet : undefined;
}

/** The line with these moves after the point on the board, which stays the same. */
function follow(line: Line, moves: NormalMove[]): Line {
  let end = line;
  for (const move of moves) end = end.play(move);
  let back = end;
  while (back.ply > line.ply) back = back.back();
  return back;
}
