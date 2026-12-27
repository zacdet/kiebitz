/**
 * Asks the engine again what follows the wrong moves in src/why/cases.json. That is needed when
 * the engine changes. `pnpm test` then shows whether they still cost the same.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Chess } from 'chessops/chess';
import { makeUci } from 'chessops/util';
import { NODES, type Engine } from '../src/engine/engine';
import { wrongMove, type Case } from '../src/why/cases.test-support';
import { withStockfish } from './stockfish';

const file = 'src/why/cases.json';
const cases: Case[] = JSON.parse(readFileSync(file, 'utf8'));

async function ask(engine: Engine, position: Chess): Promise<Case['reply']> {
  const { score, moves } = (await engine.search(position, NODES))!;
  return { ...score, moves: moves.map(makeUci).join(' ') };
}

const asked = await withStockfish(cases, async (one, engine) => {
  const line = wrongMove(one);
  const reply = await ask(engine, line.position);
  return { ...one, reply, start: await ask(engine, line.first().position) };
});
writeFileSync(file, `[\n${asked.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
