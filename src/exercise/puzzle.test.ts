import { expect, test } from 'vitest';
import { areaByThemes, readPack } from './puzzle';

test('a pack becomes puzzles, each with its area, its themes and its source', () => {
  const source = { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' };
  const puzzle = {
    id: 'a',
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    rating: 1000,
    deviation: 80,
  };
  const puzzles = [{ ...puzzle, moves: 'a1a8 g8h8', themes: 'space endgame' }];
  expect(readPack({ source, area: 'strategy', puzzles })).toEqual([
    { ...puzzle, moves: ['a1a8', 'g8h8'], themes: ['space', 'endgame'], area: 'strategy', source },
  ]);
});

test.each([
  ['fork short', 'tactics'],
  ['fork long', 'calculation'],
  ['mate veryLong', 'calculation'],
  ['endgame short', 'endgame'],
  ['endgame long', 'endgame'],
])('puzzles from Lichess with the themes %s belong to the area %s', (themes, area) => {
  expect(areaByThemes(themes.split(' '))).toBe(area);
});
