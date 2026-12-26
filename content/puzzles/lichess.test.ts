import { readFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeUci, parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { area, readPack, type Puzzle } from '../../src/exercise/puzzle';

const file = readFileSync(new URL('./lichess.json', import.meta.url), 'utf8');
const puzzles = readPack(JSON.parse(file));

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

test('every solution follows the rules and ends with a move of the player', () => {
  for (const puzzle of puzzles) {
    expect(positions(puzzle).length, puzzle.id).toBeGreaterThanOrEqual(3);
    expect(puzzle.moves.length % 2, puzzle.id).toBe(0);
  }
});

test('a puzzle called mate ends in mate, and no other does', () => {
  for (const puzzle of puzzles) {
    const mates = positions(puzzle).map((position) => position.isCheckmate());
    expect(mates.indexOf(true), puzzle.id).toBe(
      puzzle.themes.includes('mate') ? puzzle.moves.length : -1,
    );
  }
});

test('every puzzle has an id, a rating with its deviation, themes, a source and a licence', () => {
  for (const { id, rating, deviation, themes, source } of puzzles) {
    expect(id).toMatch(/^\w{5}$/);
    expect(rating, id).toBeGreaterThanOrEqual(600);
    expect(rating, id).toBeLessThan(2600);
    expect(deviation, id).toBeGreaterThan(0);
    expect(deviation, id).toBeLessThanOrEqual(90);
    expect(themes.length, id).toBeGreaterThan(0);
    for (const theme of themes) expect(theme, id).toMatch(/^[a-z]\w+$/i);
    expect(source.name, id).toBe('Lichess puzzle database');
    expect(source.url, id).toBe('https://database.lichess.org/#puzzles');
    expect(source.license, id).toBe('CC0-1.0');
  }
});

test('no puzzle comes twice, not even under another id', () => {
  expect(new Set(puzzles.map(({ id }) => id)).size).toBe(puzzles.length);
  // What the player gets to see: the pieces, the side to move, castling and en passant.
  const seen = puzzles.map((puzzle) =>
    makeFen(positions(puzzle)[1]!.toSetup()).split(' ').slice(0, 4).join(' '),
  );
  expect(new Set(seen).size).toBe(puzzles.length);
});

test('there are tactics, long lines and endgames, from easy to hard', () => {
  const hundreds = Array.from({ length: 10 }, (_, step) => 600 + 200 * step);
  for (const wanted of ['tactics', 'calculation', 'endgame']) {
    for (const from of hundreds) {
      const found = puzzles.filter(
        (puzzle) => area(puzzle) === wanted && puzzle.rating >= from && puzzle.rating < from + 200,
      );
      expect(found.length, `${wanted} from ${from}`).toBeGreaterThanOrEqual(20);
    }
  }
});
