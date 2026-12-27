/**
 * Measures how often it is true what the app says about a wrong move:
 *
 *     pnpm why:measure --seed 14 --count 300 --out moves.jsonl [--used ids.txt]
 *
 * It draws the moves by chance and asks the engine the way the app does. If the app says that a
 * move leads to mate or costs material, the engine looks once more, at ten times as many positions.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { makeUci } from 'chessops/util';
import type { Line } from '../src/board/line';
import { NODES, type Engine, type Finding } from '../src/engine/engine';
import { askAbout } from '../src/why/ask';
import { ENOUGH } from '../src/why/material';
import { follow, lossesUntilQuiet, type Cost, type Reply } from '../src/why/reply';
import { draw, supply, wrongMoveFor } from './draw';
import { withStockfish } from './stockfish';

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: {
    seed: { type: 'string', default: '1' },
    count: { type: 'string', default: '300' },
    out: { type: 'string' },
    /** Ids of puzzles that it must not draw, one per line. */
    used: { type: 'string' },
  },
});
const used = new Set(values.used ? readFileSync(values.used, 'utf8').split(/\s+/) : []);
if (values.out) writeFileSync(values.out, '');

const measured = await withStockfish(
  draw(supply(), values.seed, Number(values.count), used),
  async (drawn, engine) => {
    const wrong = await wrongMoveFor(drawn, engine);
    const cost = (await said(wrong, engine))?.cost;
    const isChecked = cost === 'mate' || cost === 'material';
    const deep = isChecked ? await engine.search(wrong.position, 10 * NODES) : undefined;
    const isTrue = deep && holds(cost!, wrong, deep);
    if (values.out) {
      const { puzzle, exercise, ply, plausible } = drawn;
      const move = makeUci(wrong.lastMove!);
      const found = deep && { ...deep.score, moves: deep.moves.map(makeUci).join(' ') };
      const row = { id: puzzle.id, exercise: exercise.key, ply, move, plausible, cost, isTrue };
      appendFileSync(values.out, `${JSON.stringify({ ...row, deep: found })}\n`);
    }
    return { cost, isTrue };
  },
);

for (const cost of ['mate', 'material', 'missed', 'worse', undefined] as const) {
  const those = measured.filter((move) => move.cost === cost);
  const checked = those.filter(({ isTrue }) => isTrue !== undefined);
  const share = `${Math.round((100 * those.length) / measured.length)} %`;
  const truth = `${checked.filter(({ isTrue }) => isTrue).length} of ${checked.length} true`;
  const name = cost ?? 'nothing';
  console.log(
    name.padEnd(9),
    `${those.length}`.padStart(4),
    share.padStart(5),
    checked.length ? truth : '',
  );
}

/** What the app says in the end. */
async function said(wrong: Line, engine: Engine): Promise<Reply | undefined> {
  let latest: Reply | undefined;
  await askAbout(wrong, engine, new AbortController().signal, (reply) => (latest = reply));
  return latest;
}

/** Whether mate still follows, or the player still loses at least two pawns' worth. */
function holds(cost: Cost, wrong: Line, { score, moves }: Finding): boolean {
  if ('mate' in score && score.mate > 0) return true;
  const losses = lossesUntilQuiet(follow(wrong, moves));
  return cost === 'material' && (losses?.at(-1) ?? 0) >= ENOUGH;
}
