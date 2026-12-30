import { moveEquals } from 'chessops/util';
import { blunderOf } from '../blunder/blunder';
import { isGood } from '../blunder/check';
import { longLook } from '../blunder/examine';
import type { ComparingEngine } from '../engine/engine';
import type { PastBlunder } from '../game/blunders';
import type { Ask } from '../why/ask';
import { askInGame } from '../why/game';
import { keptWhy } from '../why/kinds';

/**
 * Asks the engine about a move that somebody makes instead of a blunder from a game, or about the
 * blunder itself. First it tells whether the move is good enough, for a player who is as strong as
 * they were in the game. If it is not, it tells what follows, and then why it was wrong. For that,
 * the same goes as for any other move in a game. But where the game has stopped at the blunder, what
 * it has said counts. If the engine does not work, it tells nothing.
 */
export const askInstead =
  (blunder: PastBlunder, engine: ComparingEngine): Ask =>
  async ({ move }, signal, tell) => {
    const { beginning, known } = blunder;
    const look = await longLook(engine, move, known, signal);
    if (signal.aborted) return;
    if (!look) return tell();
    const { line, cost } = blunderOf(move, look, known);
    const answer = { line, cost, isGood: isGood(move, look, beginning.strength) };
    if (answer.isGood) return tell(answer);
    tell({ ...answer, lost: 'open' });
    const again = moveEquals(move.lastMove!, blunder.line.lastMove!) ? blunder : undefined;
    const why =
      (again && keptWhy(again)) ??
      (await askInGame(move, engine, { first: look, hasStopped: again?.hasStopped, signal }));
    if (signal.aborted) return;
    tell(why && { ...answer, lost: why.lost, missed: why.missed, isSure: true });
  };
