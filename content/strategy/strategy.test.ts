import { readFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { Attempt } from '../../src/exercise/attempt';
import { readPack, type Puzzle } from '../../src/exercise/puzzle';

const read = (path: string) =>
  readPack(JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')));
const puzzles = read('./strategy.json');

const position = ({ fen }: Puzzle) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

test('every puzzle is one move that follows the rules, and whoever finds it has solved it', () => {
  for (const puzzle of puzzles) {
    const { id, moves } = puzzle;
    expect(moves, id).toHaveLength(1);
    const attempt = Attempt.at(puzzle);
    expect(attempt.canMove, id).toBe(true);
    expect(attempt.play(parseUci(moves[0]!) as NormalMove).solved, id).toBe(true);
  }
});

test('every puzzle has an id of its own, a rating, themes, a source and a licence', () => {
  for (const { id, rating, deviation, area, themes, source } of puzzles) {
    expect(id).toMatch(/^strategy-\d+$/);
    expect([1350, 1650, 1900, 2100], id).toContain(rating);
    expect(deviation, id).toBe(150);
    expect(area, id).toBe('strategy');
    expect(themes.length, id).toBeGreaterThan(0);
    for (const theme of themes) expect(theme, id).toMatch(/^[a-z]+$/i);
    expect(source, id).toMatchObject({
      name: 'chess-position-analysis-results',
      url: 'https://github.com/neilgd/chess-position-analysis-results',
      license: 'MIT',
    });
  }
});

test('no puzzle comes twice, not even under another id', () => {
  expect(new Set(puzzles.map(({ id }) => id)).size).toBe(puzzles.length);
  // What the player gets to see: the pieces, the side to move, castling and en passant.
  const seen = puzzles.map((puzzle) =>
    makeFen(position(puzzle).toSetup()).split(' ').slice(0, 4).join(' '),
  );
  expect(new Set(seen).size).toBe(puzzles.length);
});

test('there are enough puzzles for players from 1200 to 1800', () => {
  const count = (wanted: number) => puzzles.filter(({ rating }) => rating === wanted).length;
  expect(count(1350)).toBeGreaterThan(1200);
  expect(count(1650)).toBeGreaterThan(800);
});

test('no name of a theme means something else in the puzzles from Lichess', () => {
  const lichess = new Set(read('../puzzles/lichess.json').flatMap(({ themes }) => themes));
  const themes = new Set(puzzles.flatMap(({ themes }) => themes));
  expect(themes.size).toBe(13);
  expect([...themes].filter((theme) => lichess.has(theme))).toEqual([]);
});
