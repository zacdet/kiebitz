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
 * left behind. It also keeps whatever it has just drawn twice, and gives one of them back only after
 * a good second. In a large window, that is 20 MB in the page and more in the process that draws it.
 */
const REST_BEFORE = 1500;

/** So long it takes to translate most of the engine once that is loaded. */
const REST_AFTER = 1000;

/** Whether the engine has worked so much that it has to start anew before a search like that. */
export const hasToStartAnew = ({ worked }: SharedEngine, nodes: number): boolean =>
  worked + START + nodes > STRETCH;

/**
 * Loads the engine once more, unless nobody needs it any more by then. Whatever takes much memory
 * for a moment has to happen one after the other, so it rests in between.
 */
export async function startAnew(
  engine: SharedEngine,
  isNeeded: () => boolean,
  rest: Rest,
): Promise<void> {
  engine.unload();
  await rest(REST_BEFORE);
  if (!isNeeded()) return;
  // At a single position there is nothing to find. This only loads the engine.
  const [anything] = await engine.inBackground.bestMoves(Chess.default(), 1, 1);
  if (anything) await rest(REST_AFTER);
}
