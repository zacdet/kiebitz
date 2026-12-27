/**
 * Draws wrong moves by chance and writes down what the app says about them:
 *
 *     pnpm why:sample --seed 21 [--count 100] [--from 0] [--out sample.jsonl]
 *
 * It draws equally from all exercises without strategy. Every other round it only draws from the
 * five best moves after the solution, because most of the others nobody would play. No puzzle is
 * drawn that is in scripts/why-used.txt, and those that it draws are added there: once somebody has
 * looked at a puzzle to make the reasons better, it no longer tells how good they are.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { puzzles } from '../content/packs.test-support';
import type { Reason } from '../src/why/reason';
import { addDrawn, draw, usedBefore, wrongMoveFor } from './draw';
import { whatTheAppSays } from './sample';
import { withStockfish } from './stockfish';

const list = 'scripts/why-used.txt';
const kinds: Reason['kind'][] = ['mate', 'takingBack', 'winning'];

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: {
    seed: { type: 'string' },
    count: { type: 'string', default: '100' },
    /** Leaves out so many at the start, to go on with an earlier draw. */
    from: { type: 'string', default: '0' },
    out: { type: 'string', default: 'why-sample.jsonl' },
  },
});
const { seed, out } = values;
if (!seed) throw new Error('It needs a seed: pnpm why:sample --seed 21');

const used = readFileSync(list, 'utf8');
const draws = draw(puzzles, seed, Number(values.count), usedBefore(used, seed));
writeFileSync(list, addDrawn(used, seed, draws));

writeFileSync(out, '');
const rows = await withStockfish(draws.slice(Number(values.from)), async (drawn, engine) => {
  const { puzzle, exercise, ply, plausible } = drawn;
  const said = await whatTheAppSays(puzzle, await wrongMoveFor(drawn, engine), engine);
  const row = { id: puzzle.id, exercise: exercise.key, ply, plausible, ...said };
  appendFileSync(out, `${JSON.stringify(row)}\n`);
  return row;
});
// They were not done in the order in which they were drawn.
writeFileSync(out, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));

const share = (of: typeof rows, all: typeof rows) =>
  `${of.length}`.padStart(5) + `${Math.round((100 * of.length) / all.length)} %`.padStart(7);
const withReason = rows.filter(({ kind }) => kind);
console.log('With a reason'.padEnd(20), share(withReason, rows), ` of ${rows.length}`);
for (const kind of kinds) {
  console.log(
    `  ${kind}`.padEnd(20),
    share(
      rows.filter((row) => row.kind === kind),
      rows,
    ),
  );
}
for (const key of new Set(rows.map(({ exercise }) => exercise))) {
  const own = rows.filter(({ exercise }) => exercise === key);
  console.log(
    key.padEnd(20),
    share(
      own.filter(({ kind }) => kind),
      own,
    ),
  );
}
