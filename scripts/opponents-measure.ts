/**
 * Lets the opponents play against each other, with the engine that is in the app, and writes down
 * how strong they are:
 *
 *     pnpm opponents:measure [--games 10]
 *
 * All games together took six and a half hours on a busy Mac, and should take about half of that on
 * a quiet one. Each of them is added to test-games.jsonl when it is over, so you can stop at any
 * time, and the next time it goes on from there. After a change it only plays the games again in
 * which somebody plays differently now.
 *
 * With `--games`, every pairing plays that many with each colour. That is for trying something out,
 * so they are other games, and neither the table nor the strengths change.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { ENGINE_VERSION } from '../src/engine/engine';
import { OPPONENTS_VERSION } from '../src/game/opponents';
import { pointsIn, table } from '../src/game/test-games.test-support';
import {
  gamesToPlay,
  needsNewVersion,
  pairings,
  sidesOf,
  strengthsIn,
  tableOf,
  withStrengths,
  type GameToPlay,
} from './opponents-table';
import { ENGINES, withStockfish } from './stockfish';
import { fingerprints, playGame, type TestGame } from './test-games';

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: { games: { type: 'string' } },
});
const isTrial = values.games !== undefined;

const today = {
  version: OPPONENTS_VERSION,
  engine: ENGINE_VERSION,
  fingerprints: await fingerprints(),
};
if (!isTrial && needsNewVersion(table, today)) {
  throw new Error(
    `Games against version ${OPPONENTS_VERSION} of the opponents count with the strengths of then. ` +
      'They play differently now, so raise OPPONENTS_VERSION first.',
  );
}

/** A game that is over. The key says who has played it, and how these two played then. */
type Row = TestGame & { key: string; seconds: number };
const file = 'test-games.jsonl';
const rows = new Map<string, Row>();
if (existsSync(file)) {
  for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const row: Row = JSON.parse(line);
    rows.set(row.key, row);
  }
}
const keyOf = ({ stronger, weaker, lot }: GameToPlay) =>
  [today.engine, today.fingerprints[stronger], today.fingerprints[weaker], lot].join(' ');

const all = isTrial ? pairings.map((one) => ({ ...one, games: Number(values.games) })) : pairings;
const games = gamesToPlay(all, isTrial);
const missing = games.filter((one) => !rows.has(keyOf(one)));
console.log(`${missing.length} of ${games.length} games are still to be played.`);
await withStockfish(missing, async (one, engine) => {
  const { white, black } = sidesOf(one);
  const begin = performance.now();
  const game = await playGame(white, black, one.lot, engine);
  const seconds = Math.round((performance.now() - begin) / 100) / 10;
  const row: Row = { key: keyOf(one), ...game, seconds };
  appendFileSync(file, `${JSON.stringify(row)}\n`);
  rows.set(row.key, row);
});

const found = tableOf(games.map((one) => ({ ...one, ...rows.get(keyOf(one))! })));
const strengths = strengthsIn(found.pairings);

for (const { stronger, weaker, results } of found.pairings) {
  const both = results.white + results.black;
  const count = (sign: string) => both.split(sign).length - 1;
  console.log(
    `${stronger} against ${weaker}`.padEnd(20),
    `${((100 * pointsIn(both)) / both.length).toFixed(1)} %`.padStart(7),
    `of ${both.length} games: ${count('1')} won, ${count('=')} drawn, ${count('0')} lost`,
  );
}
for (const [who, { elo, error }] of [...strengths].sort(([, a], [, b]) => a.elo - b.elo)) {
  const { takesBack, leavesQueen } = found.habits[who]!;
  console.log(
    `${who}`.padEnd(8),
    `${Math.round(elo)}`.padStart(5),
    `± ${Math.round(error)}`.padEnd(6),
    `takes back ${Math.round(100 * takesBack)} %,`,
    `gives its queen away early in ${Math.round(100 * leavesQueen)} % of its games`,
  );
}
const seconds = games.reduce((sum, one) => sum + rows.get(keyOf(one))!.seconds, 0);
const minutes = Math.round(seconds / ENGINES / 60);
console.log(`${ENGINES} engines side by side took ${minutes} minutes (${cpus()[0]!.model}).`);

if (!isTrial) {
  writeFileSync(
    'src/game/test-games.json',
    `{\n"version": ${today.version},\n"engine": "${today.engine}",\n` +
      `"fingerprints": ${JSON.stringify(today.fingerprints)},\n` +
      `"habits": ${JSON.stringify(found.habits)},\n` +
      `"pairings": ${inLines(found.pairings)},\n"games": ${inLines(found.games)}\n}\n`,
  );
  const path = 'src/game/strengths.json';
  const older = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const versions = Object.entries(withStrengths(older, OPPONENTS_VERSION, strengths));
  const lines = versions.map(([version, own]) => `"${version}": ${JSON.stringify(own)}`);
  writeFileSync(path, `{\n${lines.join(',\n')}\n}\n`);
}

function inLines(rows: unknown[]): string {
  return `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]`;
}
