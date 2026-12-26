import { expect, test } from 'vitest';
import { readPack, type Pack } from './puzzle';

/** A pack with one puzzle for each of these lists of themes. */
const pack = (...themes: string[]): Pack => ({
  source: { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' },
  puzzles: themes.map((themes, i) => ({
    id: `test-${i}`,
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    moves: 'a1a8',
    rating: 1000,
    deviation: 80,
    themes,
  })),
});

const areas = (pack: Pack) => readPack(pack).map(({ area }) => area);

test('the themes of a puzzle tell its area, and the endgame comes first', () => {
  expect(
    areas(pack('fork short', 'fork long', 'mate veryLong', 'endgame short', 'endgame long')),
  ).toEqual(['tactics', 'calculation', 'calculation', 'endgame', 'endgame']);
});

test('a pack can name one area for all its puzzles, whatever their themes are', () => {
  expect(areas({ ...pack('space', 'endgame', 'long'), area: 'strategy' })).toEqual([
    'strategy',
    'strategy',
    'strategy',
  ]);
});
