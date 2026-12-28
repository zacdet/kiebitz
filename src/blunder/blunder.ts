import { Line } from '../board/line';
import { NODES } from '../engine/engine';
import { aftermath, type Cost } from '../why/aftermath';
import type { Look } from '../why/game';
import { GLANCE, type Known } from './examine';

/** What there is to say about a blunder, apart from the reason. */
export interface Blunder {
  /**
   * The game up to it. After it come the best reply and how it may go on, as far as the board shows
   * that. If the game is over, nothing does.
   */
  line: Line;
  /** What it costs. If the game is over, it is the win. */
  cost: Cost | 'draw';
  /** The game up to the position before it. After that comes the best move. */
  better: Line;
}

/**
 * What a blunder leads to, after what the engine has found before and after it. Whether it has only
 * missed a chance depends on how good the position was before the last move of the opponent. That is
 * known if the engine has looked at the move of the player before.
 */
export function blunderOf(move: Line, { before, after }: Look, known: Known): Blunder {
  const line = move.withoutRest();
  const better = line.back().withoutRest().followedBy(before.moves.slice(0, 1));
  if (!after) return { line, cost: 'draw', better };
  const earlier = line.ply >= 2 ? line.at(line.ply - 2) : undefined;
  const found = earlier && (known(earlier, NODES) ?? known(earlier, GLANCE));
  const [from, start] = found ? [earlier, found] : [line.back(), before];
  const wrong = Line.from(from.position).followedBy(from.rest).last();
  const { line: follows, cost } = aftermath(wrong, after, start);
  // Compared with some start, a move always costs something.
  return { line: line.followedBy(follows.rest), cost: cost!, better };
}
