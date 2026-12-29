/**
 * Asks the engine again about the moves in src/blunder/cases.json and good-cases.json. That is needed
 * when the engine changes, or how many positions it looks at. `pnpm test` then shows whether the app
 * still finds the same blunders, and takes the same moves for good enough.
 */
import { lineOf, writeLook, type Case, type GoodCase } from '../src/blunder/cases.test-support';
import { examineWith, longLook } from '../src/blunder/examine';
import type { ComparingEngine } from '../src/engine/engine';
import { writeFinding } from '../src/why/cases.test-support';
import { renew } from './cases';

await renew<Case>('src/blunder/cases.json', async (one, engine) => {
  const move = lineOf(one);
  const looks: Case['looks'] = [];
  const bestMoves: ComparingEngine['bestMoves'] = async (line, count, nodes, ...others) => {
    const found = await engine.bestMoves(line, count, nodes, ...others);
    let look = looks.find((look) => look.nodes === nodes);
    if (!look) looks.push((look = { nodes }));
    look[line === move ? 'after' : 'before'] = writeFinding(found[0]!);
    return found;
  };
  await examineWith({ bestMoves }, move, one.strength);
  return { ...one, looks };
});

await renew<GoodCase>('src/blunder/good-cases.json', async (one, engine) => ({
  ...one,
  look: writeLook((await longLook(engine, lineOf(one)))!),
}));
