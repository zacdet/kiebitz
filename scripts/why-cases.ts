/**
 * Asks the engine again what follows the wrong moves in src/why/cases.json. That is needed when
 * the engine changes. `pnpm test` then shows whether they still cost the same.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { NODES } from '../src/engine/engine';
import { gameUpTo, writeFinding, type Case } from '../src/why/cases.test-support';
import { withStockfish } from './stockfish';

const file = 'src/why/cases.json';
const cases: Case[] = JSON.parse(readFileSync(file, 'utf8'));

const asked = await withStockfish(cases, async (one, engine): Promise<Case> => {
  const line = gameUpTo(one);
  const after = await engine.search(line.position, NODES);
  const start = await engine.search(line.first().position, NODES);
  return { ...one, after: writeFinding(after!), start: writeFinding(start!) };
});
writeFileSync(file, `[\n${asked.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
