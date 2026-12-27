import type { Line } from '../board/line';
import { NODES, type Engine } from '../engine/engine';
import { aftermath, type Aftermath } from './aftermath';

/**
 * How long somebody waits for the reply at most, in milliseconds. By then most players will have
 * given up on it.
 */
export const PATIENCE = 5000;

/** The first search has to wait for the engine as well, so it does not tell how long others take. */
let isLoaded = false;

/** Whether the engine needed longer than that, the last time that anybody could tell. */
let tooSlow = false;

/** Whether to wait for the reply at all. On slow devices, players would wait in vain every time. */
export const isWorthTheWait = () => !tooSlow;

/**
 * Asks the engine what follows a wrong move, and tells it as soon as the board can show it. If only
 * the start of the puzzle can tell what the move costs, it tells it once more when that is known. If
 * the engine does not work, it tells that there is nothing more to come.
 */
export async function askAbout(
  wrong: Line,
  engine: Engine,
  signal: AbortSignal,
  tell: (known?: Aftermath) => void,
): Promise<void> {
  const asked = performance.now();
  const after = await engine.search(wrong.position, NODES, signal);
  const time = performance.now() - asked;
  if (isLoaded && (time > PATIENCE || !signal.aborted)) tooSlow = time > PATIENCE;
  isLoaded = true;
  if (signal.aborted) return;
  const known = after && aftermath(wrong, after);
  tell(known);
  if (!after || known!.cost) return;
  const start = await engine.search(wrong.first().position, NODES, signal);
  if (signal.aborted) return;
  tell(start && aftermath(wrong, after, start));
}
