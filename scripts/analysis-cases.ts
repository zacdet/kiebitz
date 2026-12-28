/**
 * Asks the engine again about the positions in src/analysis/cases.json. That is needed when the
 * engine changes. `pnpm test` then shows whether the best moves are still good enough.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MOVES, THOROUGH } from '../src/analysis/analyst';
import type { Case } from '../src/analysis/cases.test-support';
import { writeFinding } from '../src/why/cases.test-support';
import { position } from '../src/why/play.test-support';
import { withStockfish } from './stockfish';

const file = 'src/analysis/cases.json';
const cases: Case[] = JSON.parse(readFileSync(file, 'utf8'));

const asked = await withStockfish(cases, async ({ fen }, engine): Promise<Case> => {
  const look = async (nodes: number) =>
    (await engine.bestMoves(position(fen), MOVES, nodes)).map(writeFinding);
  return { fen, found: await look(THOROUGH), longer: await look(10 * THOROUGH) };
});
writeFileSync(file, `[\n${asked.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
