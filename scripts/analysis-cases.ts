/**
 * Asks the engine again about the positions in src/analysis/cases.json. That is needed when the
 * engine changes. `pnpm test` then shows whether the best moves are still good enough.
 */
import { MOVES, THOROUGH } from '../src/analysis/analyst';
import type { Case } from '../src/analysis/cases.test-support';
import { writeFinding } from '../src/why/cases.test-support';
import { position } from '../src/why/play.test-support';
import { renew } from './cases';

await renew<Case>('src/analysis/cases.json', async ({ fen }, engine) => {
  const look = async (nodes: number) =>
    (await engine.bestMoves(position(fen), MOVES, nodes)).map(writeFinding);
  return { fen, found: await look(THOROUGH), longer: await look(10 * THOROUGH) };
});
