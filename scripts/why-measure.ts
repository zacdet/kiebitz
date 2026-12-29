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
import { puzzles } from '../content/packs.test-support';
import type { Line } from '../src/board/line';
import { NODES, type Engine, type Finding } from '../src/engine/engine';
import { lossesUntilQuiet, type Aftermath, type Cost } from '../src/why/aftermath';
import { askAbout, type Question } from '../src/why/ask';
import { writeFinding } from '../src/why/cases.test-support';
import { ENOUGH } from '../src/why/material';
import { play } from '../src/why/play.test-support';
import { draw, wrongMoveFor } from './draw';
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
  draw(puzzles, values.seed, Number(values.count), used),
  async (drawn, engine) => {
    const wrong = await wrongMoveFor(drawn, engine);
    const solution = play(drawn.puzzle.fen, drawn.puzzle.moves.join(' '));
    const cost = (await said({ move: wrong, solution }, engine))?.cost;
    const isChecked = cost === 'mate' || cost === 'material';
    const deep = isChecked ? await engine.search(wrong.position, 10 * NODES) : undefined;
    const isTrue = deep && holds(cost!, wrong, deep);
    if (values.out) {
      const { puzzle, exercise, ply, plausible } = drawn;
      const move = makeUci(wrong.lastMove!);
      const row = { id: puzzle.id, exercise: exercise.key, ply, move, plausible, cost, isTrue };
      const found = deep && writeFinding(deep);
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
async function said(question: Question, engine: Engine): Promise<Aftermath | undefined> {
  let latest: Aftermath | undefined;
  await askAbout(question, engine, new AbortController().signal, (known) => (latest = known));
  return latest;
}

/** Whether mate still follows, or the player still loses at least two pawns' worth. */
function holds(cost: Cost, wrong: Line, { score, moves }: Finding): boolean {
  if ('mate' in score && score.mate > 0) return true;
  const losses = lossesUntilQuiet(wrong.followedBy(moves));
  return cost === 'material' && (losses?.at(-1) ?? 0) >= ENOUGH;
}
