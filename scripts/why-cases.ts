/**
 * Asks the engine again what follows the wrong moves in src/why/cases.json. That is needed when
 * the engine changes. `pnpm test` then shows whether they still cost the same, and whether the app
 * still gives the same reasons.
 */
import { NODES } from '../src/engine/engine';
import { TWICE } from '../src/why/ask';
import { gameUpTo, writeFinding, type Case } from '../src/why/cases.test-support';
import { renew } from './cases';

await renew<Case>('src/why/cases.json', async (one, engine) => {
  const line = gameUpTo(one);
  const after = await engine.search(line.position, NODES);
  const start = await engine.search(line.first().position, NODES);
  const deeper = await engine.search(line.position, TWICE);
  return {
    ...one,
    after: writeFinding(after!),
    start: writeFinding(start!),
    deeper: writeFinding(deeper!),
  };
});
