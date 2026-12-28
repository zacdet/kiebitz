/**
 * Draws moves by chance from games, checks them the way the app does, and has the engine look again
 * at ten times as many positions:
 *
 *     pnpm blunder:sample --seed 72 --games 2026-11 [--moves 300] [--halts 60] [--grave 40]
 *
 * The games are from the open database of Lichess, equally from three groups of players: up to 1200,
 * up to 1800 and above. It only downloads the start of the month, 64 MB.
 *
 * It takes round after round until there are so many of all three: moves, halts, and grave blunders,
 * which cost 30 points or more. That takes hours. Every move goes into a file at once, and the same
 * command goes on where it was.
 *
 * No game is drawn that is in scripts/blunder-used.txt, and those that it draws are added there: once
 * somebody has looked at one to make the rule better, it no longer tells how good the rule is.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isEnough, judge, tally, type Row } from './blunders';
import { addDrawn, drawMoves, strengthAt, STRENGTHS, usedBefore } from './draw';
import { gamesOf, readGames, type Game } from './games';
import { withStockfish } from './stockfish';

const list = 'scripts/blunder-used.txt';

/** So many moves are done before it looks whether that is enough. All groups have as many of them. */
const ROUND = 50 * STRENGTHS.length;

/** In case there are never enough. */
const ROUNDS = 30;

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: {
    seed: { type: 'string' },
    /** A month like "2026-11" */
    games: { type: 'string' },
    moves: { type: 'string', default: '300' },
    halts: { type: 'string', default: '60' },
    grave: { type: 'string', default: '40' },
  },
});
const { seed, games: month } = values;
if (!seed || !month) throw new Error('pnpm blunder:sample --seed 72 --games 2026-11');
const wanted = {
  moves: Number(values.moves),
  halts: Number(values.halts),
  grave: Number(values.grave),
};

const games: Game[] = [];
for await (const game of readGames(await gamesOf(month))) games.push(game);
const used = usedBefore(readFileSync(list, 'utf8'), seed);
const drawn = drawMoves(games, seed, ROUND * ROUNDS, used);

const out = `blunder-sample-${month}-${seed}.jsonl`;
const before = existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean) : [];
const known = new Map(before.map((line) => JSON.parse(line) as Row).map((row) => [row.id, row]));

let rows: Row[] = [];
for (let round = 0; round < ROUNDS && !isEnough(rows, wanted); round++) {
  const moves = drawn.slice(round * ROUND, (round + 1) * ROUND);
  writeFileSync(
    list,
    addDrawn(
      readFileSync(list, 'utf8'),
      seed,
      moves.map(({ game }) => game.id),
    ),
  );
  const found = await withStockfish(moves, async (move, engine) => {
    const row = known.get(`${move.game.id}#${move.ply + 1}`) ?? (await judge(move, engine));
    if (!known.has(row.id)) appendFileSync(out, `${JSON.stringify(row)}\n`);
    return row;
  });
  rows = [...rows, ...found];
  report();
}
// They were not done in the order in which they were drawn.
writeFileSync(out, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));

function report(): void {
  const groups = STRENGTHS.map((strength, i) => {
    const next = STRENGTHS[i + 1];
    const { moves, halts, ...more } = tally(rows.filter((row) => row.strength === strength));
    const perGame = ((halts / moves) * movesInAGame(strength)).toFixed(1);
    return {
      players: next ? `below ${next}` : `from ${strength} on`,
      moves,
      halts,
      perGame,
      ...more,
    };
  });
  console.table([...groups, { players: 'all', ...tally(rows) }]);
}

/** How many moves a player of this group makes in a game, on average. */
function movesInAGame(strength: number): number {
  const sides = games.flatMap((game) =>
    [0, 1]
      .filter((ply) => strengthAt(game, ply) === strength)
      .map((ply) => Math.ceil((game.moves.length - ply) / 2)),
  );
  return sides.reduce((sum, moves) => sum + moves, 0) / sides.length;
}
