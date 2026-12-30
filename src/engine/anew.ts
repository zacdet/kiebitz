import { Chess } from 'chessops/chess';
import type { Rest } from '../progress/rests';
import type { SharedEngine } from './engine';

/**
 * After so many positions, the engine is unloaded, and it starts anew. Otherwise WebKit comes to
 * translate its largest function a second time, and that takes up to 90 MB for a moment. On the fast
 * cores of a Mac as on the slow ones, that never happened before 30 million.
 */
const STRETCH = 20_000_000;

/** Many short searches bring that nearer as well. So each of them counts as so many positions more. */
export const START = 250_000;

/**
 * So long, in milliseconds, WebKit takes to clear up what the engine or the page before this one has
 * left behind, and as long to translate most of the engine once that is loaded.
 */
const REST = 1000;

/** Whether the engine has worked so much that it has to start anew before a search like that. */
export const hasToStartAnew = ({ worked }: SharedEngine, nodes: number): boolean =>
  worked + START + nodes > STRETCH;

/**
 * Loads the engine once more, unless nobody needs it any more by then. Whatever takes much memory
 * for a moment has to happen one after the other.
 */
export async function startAnew(
  engine: SharedEngine,
  isNeeded: () => boolean,
  rest: Rest,
): Promise<void> {
  engine.unload();
  await rest(REST);
  if (!isNeeded()) return;
  // At a single position there is nothing to find. This only loads the engine.
  const [anything] = await engine.inBackground.bestMoves(Chess.default(), 1, 1);
  if (anything) await rest(REST);
}
