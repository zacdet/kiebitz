/**
 * Draws wrong moves by chance and writes down what the app says about them:
 *
 *     pnpm why:sample --seed 21 [--count 100] [--from 0] [--out why-sample.jsonl]
 *     pnpm why:sample --seed 21 --games 2026-10
 *     pnpm why:sample --seed 21 --games 2026-10 --count 5000 --evaluations evaluations.jsonl
 *
 * At puzzles it draws equally from all exercises without strategy. Every other round it only draws
 * from the five best moves after the solution, because most of the others nobody would play.
 *
 * With a month, it draws blunders from the games of that month in the open database of Lichess,
 * equally from three groups of players: up to 1200, up to 1800 and above. It only downloads the
 * start of the file, 64 MB.
 *
 * Thousands of blunders take the engine hours. With --evaluations, everything that it finds goes
 * into that file at once, and nobody asks it for the same again. So whoever has stopped the command
 * goes on with the same one. Once everything is there, it counts all of them within a minute or two,
 * also after a change to the reasons.
 *
 * In games, it also names every blunder with an arrow that begins where no piece stands, and ends
 * with 1 if there is one. Such an arrow belongs to another reply or better move
 * than the board shows.
 *
 * No puzzle and no game is drawn that is in scripts/why-used.txt, and those that it draws are added
 * there: once somebody has looked at one to make the reasons better, it no longer tells how good
 * they are.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { puzzles } from '../content/packs.test-support';
import type { Engine } from '../src/engine/engine';
import { addDrawn, draw, drawBlunders, eloAt, lineOf, usedBefore, wrongMoveFor } from './draw';
import { KnownEvaluations } from './evaluations';
import { gamesOf, readGames, type Game } from './games';
import { whatTheAppSays, whyItWasABlunder } from './sample';
import { withStockfish } from './stockfish';

const list = 'scripts/why-used.txt';

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: {
    seed: { type: 'string' },
    /** A month like "2026-10". Without it, the wrong moves are at puzzles. */
    games: { type: 'string' },
    count: { type: 'string', default: '100' },
    /** Leaves out so many at the start, to go on with an earlier draw. */
    from: { type: 'string', default: '0' },
    out: { type: 'string', default: 'why-sample.jsonl' },
    /** What the engine has found so far, from any run before. Whatever is new goes in there, too. */
    evaluations: { type: 'string' },
  },
});
const { seed, games: month, out } = values;
if (!seed) throw new Error('It needs a seed: pnpm why:sample --seed 21');
const count = Number(values.count);
const used = usedBefore(readFileSync(list, 'utf8'), seed);

const evaluations = new KnownEvaluations(values.evaluations);

if (month) {
  const games: Game[] = [];
  for await (const game of readGames(await gamesOf(month))) games.push(game);
  const draws = drawBlunders(games, seed, count, used);
  const ids = draws.map(({ game }) => game.id);
  const rows = await writeDown(draws, ids, async (drawn, engine) => {
    const { game, ply, strength } = drawn;
    const elo = eloAt(game, ply);
    // At Lichess, this is the address of the position after the blunder.
    const blunder = { id: `${game.id}#${ply + 1}`, elo, strength };
    const said = await evaluations.with(blunder, engine, (engine) =>
      whyItWasABlunder(lineOf(drawn), engine, elo),
    );
    return { ...blunder, ...said };
  });
  // A blunder can have a reason in both places.
  const places: Place<(typeof rows)[number]>[] = [
    { name: 'next to the reply', kindOf: ({ lost }) => lost },
    { name: 'at the solution', kindOf: ({ missed }) => missed },
  ];
  report(rows, places, 'strength');
  console.log('\nOnly where the app would halt');
  const halts = rows.filter((row) => row.halts);
  report(halts, places, 'strength');
  const faults = rows.flatMap((row) => {
    const { id, blunder, reply, shown, proof = [], marks = [], strayProof, strayMarks } = row;
    const move = `  ${id} ${blunder}`;
    return [
      ...(strayProof.length
        ? [`${move}, reply ${reply.split(' ')[0]}: ${strayProof.join(' ')} of ${proof.join(' ')}`]
        : []),
      ...(strayMarks.length
        ? [`${move}, better ${shown}: ${strayMarks.join(' ')} of ${marks.join(' ')}`]
        : []),
    ];
  });
  const marked = rows.filter(({ proof, marks }) => proof || marks).length;
  console.log(['', ...faults].join('\n'));
  console.log(
    `Arrows that begin where no piece stands: ${faults.length}, ${marked} blunders with marks`,
  );
  if (faults.length) process.exitCode = 1;
} else {
  const draws = draw(puzzles, seed, count, used);
  const ids = draws.map(({ puzzle }) => puzzle.id);
  const rows = await writeDown(draws, ids, async (drawn, engine) => {
    const { puzzle, exercise, ply, plausible } = drawn;
    const { id } = puzzle;
    const said = await evaluations.with({ id }, engine, async (engine) =>
      whatTheAppSays(puzzle, await wrongMoveFor(drawn, engine), engine),
    );
    return { id, exercise: exercise.key, ply, plausible, ...said };
  });
  const places: Place<(typeof rows)[number]>[] = [
    { name: 'next to the reply', kindOf: ({ lost }) => lost },
    { name: 'at the solution', kindOf: ({ kind }) => kind },
  ];
  report(rows, places, 'exercise');
}

/** Asks the engine about everything that was drawn, and writes one line for each into the file. */
async function writeDown<Drawn, Row>(
  draws: Drawn[],
  ids: string[],
  rowFor: (drawn: Drawn, engine: Engine) => Promise<Row>,
): Promise<Row[]> {
  writeFileSync(list, addDrawn(readFileSync(list, 'utf8'), seed!, ids));
  writeFileSync(out, '');
  const rows = await withStockfish(draws.slice(Number(values.from)), async (drawn, engine) => {
    const row = await rowFor(drawn, engine);
    appendFileSync(out, `${JSON.stringify(row)}\n`);
    return row;
  });
  // They were not done in the order in which they were drawn.
  writeFileSync(out, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
  console.log(`The engine was asked about ${evaluations.asked} of ${rows.length}`);
  return rows;
}

/** Where the app gives a reason, and its kind. */
interface Place<Row> {
  name: string;
  kindOf: (row: Row) => string | undefined;
}

/** Says for how many there is a reason: for all, for each place and kind, and for each group. */
function report<Row>(rows: Row[], places: Place<Row>[], group: keyof Row) {
  const say = (name: string, of: Row[], all = rows) =>
    console.log(
      name.padEnd(28),
      `${of.length}`.padStart(5) + `${((100 * of.length) / all.length).toFixed(1)} %`.padStart(9),
      ` of ${all.length}`,
    );
  const withReason = rows.filter((row) => places.some(({ kindOf }) => kindOf(row)));
  say('With a reason', withReason);
  for (const { name, kindOf } of places) {
    say(
      `  ${name}`,
      rows.filter((row) => kindOf(row)),
    );
    for (const kind of new Set(rows.map(kindOf).filter((kind) => kind !== undefined))) {
      say(
        `    ${kind}`,
        rows.filter((row) => kindOf(row) === kind),
      );
    }
  }
  for (const key of new Set(rows.map((row) => row[group]))) {
    const isIn = (row: Row) => row[group] === key;
    say(`${String(group)} ${key}`, withReason.filter(isIn), rows.filter(isIn));
  }
}
