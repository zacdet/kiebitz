import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeUci, parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { areaByThemes, measuredAreas, readPack, type Puzzle } from '../../src/exercise/puzzle';
import { packs } from '../packs.test-support';

/** The packs from Lichess: the name of the file, and what is in it. */
const files = [...packs]
  .filter(([path]) => path.startsWith('puzzles/'))
  .map(([path, pack]) => ({ name: path.slice('puzzles/'.length), pack }));

/** The positions of a puzzle: before the opponent's move, after it, and after every move of the solution. */
function positions({ id, fen, moves }: Puzzle): Chess[] {
  const all = [Chess.fromSetup(parseFen(fen).unwrap()).unwrap()];
  for (const uci of moves) {
    const next = all.at(-1)!.clone();
    const move = parseUci(uci);
    if (!move || !next.isLegal(move)) throw new Error(`${id}: ${uci} is against the rules`);
    expect(makeUci(move), id).toBe(uci);
    next.play(move);
    all.push(next);
  }
  return all;
}

/** What the player gets to see: the pieces, the side to move, castling and en passant. */
const seen = new Map<string, string>();

test.each(files)('$name: every solution follows the rules', ({ pack }) => {
  for (const puzzle of readPack(pack)) {
    const { id, moves, themes } = puzzle;
    const all = positions(puzzle);
    // It begins with the opponent's move and ends with one of the player.
    expect(moves.length, id).toBeGreaterThanOrEqual(2);
    expect(moves.length % 2, id).toBe(0);
    // A puzzle called mate ends in mate, and no other does.
    const mate = all.findIndex((position) => position.isCheckmate());
    expect(mate, id).toBe(themes.includes('mate') ? moves.length : -1);
    // No puzzle comes twice, not even under another id.
    const position = makeFen(all[1]!.toSetup()).split(' ').slice(0, 4).join(' ');
    expect(seen.get(position), `${id} is there already`).toBeUndefined();
    seen.set(position, id);
  }
});

// It takes a few seconds, but the computer may be busy with something else.
test('every puzzle has an id, a rating with its deviation, themes, a source and a licence', () => {
  const ids = files.flatMap(({ pack }) => pack.puzzles.map(({ id }) => id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const { pack } of files) {
    const { name, url, license } = pack.source;
    expect(name).toBe('Lichess puzzle database');
    expect(url).toBe('https://database.lichess.org/#puzzles');
    expect(license).toBe('CC0-1.0');
    for (const { id, rating, deviation, themes } of readPack(pack)) {
      expect(id).toMatch(/^\w{5}$/);
      expect(rating, id).toBeGreaterThanOrEqual(399);
      expect(rating, id).toBeLessThan(3000);
      expect(deviation, id).toBeGreaterThan(0);
      expect(deviation, id).toBeLessThanOrEqual(90);
      expect(themes.length, id).toBeGreaterThan(0);
      for (const theme of themes) expect(theme, id).toMatch(/^[a-z]\w+$/i);
    }
  }
}, 30_000);

test('the name of a file says what is in it: the area, and from which rating on', () => {
  for (const area of measuredAreas) {
    const mine = files.filter(({ name }) => name.startsWith(`${area}-`));
    const from = mine.map(({ name }) => Number(/-(\d{4})\.json$/.exec(name)![1]));
    expect(from[0], area).toBe(0);
    for (const [i, { name, pack }] of mine.entries()) {
      expect(pack.area, name).toBe(area);
      for (const { id, rating, themes } of readPack(pack)) {
        expect(areaByThemes(themes), id).toBe(area);
        expect(rating, id).toBeGreaterThanOrEqual(from[i]!);
        expect(rating, id).toBeLessThan(from[i + 1] ?? Infinity);
      }
    }
  }
  expect(files.every(({ pack }) => measuredAreas.some((area) => area === pack.area))).toBe(true);
});

test('there are tactics, long lines and endgames, from easy to hard', () => {
  for (const area of measuredAreas) {
    const ratings = files.flatMap(({ pack }) =>
      pack.area === area ? pack.puzzles.map(({ rating }) => rating) : [],
    );
    for (let from = 800; from < 2600; from += 100) {
      const count = ratings.filter((rating) => rating >= from && rating < from + 100).length;
      // In the whole database, only 340 good puzzles with long lines have a rating from 800 on.
      expect(count, `${area} from ${from}`).toBeGreaterThanOrEqual(from === 800 ? 340 : 400);
    }
  }
});
