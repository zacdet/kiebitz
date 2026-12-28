// A page for tests only. It hands the engine of the app to them.
import { engine } from '../../src/engine';
import { writeFinding } from '../../src/why/cases.test-support';
import { position } from '../../src/why/play.test-support';

/** What the engine finds, written as in `src/why/cases.json`. */
async function search(fen: string, nodes: number) {
  const finding = await engine.search(position(fen), nodes);
  return finding && writeFinding(finding);
}

/** The same for several of the best moves. */
const bestMoves = async (fen: string, count: number, nodes: number) =>
  (await engine.bestMoves(position(fen), count, nodes)).map(writeFinding);

export type Search = typeof search;
export type BestMoves = typeof bestMoves;

Object.assign(window, { search, bestMoves });
