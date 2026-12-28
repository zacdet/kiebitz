import { readFileSync, writeFileSync } from 'node:fs';
import type { ComparingEngine } from '../src/engine/engine';
import { withStockfish } from './stockfish';

/** Replaces each of the cases in this file by what comes of it, with the help of the engine. */
export async function renew<Case>(
  file: string,
  ask: (one: Case, engine: ComparingEngine) => Promise<Case>,
): Promise<void> {
  const cases: Case[] = JSON.parse(readFileSync(file, 'utf8'));
  const asked = await withStockfish(cases, ask);
  writeFileSync(file, `[\n${asked.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
}
