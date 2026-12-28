import { expect, test } from 'vitest';
import { beginGame } from './begin';

test('the beginning names everything that has to be known about a game', () => {
  const { beginning, entries } = beginGame({ opponent: 3, colour: 'black' }, 'a1b2', 1623.7);
  expect(entries).toEqual([beginning]);
  expect(beginning).toEqual({
    kind: 'beginning',
    player: 'black',
    // Whoever changes an opponent has to raise the version.
    opponent: { number: 3, version: 1 },
    engine: '19.0.2',
    start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    lot: 'a1b2',
    halts: false,
    strength: 1624,
  });
});

test('it stops after a blunder only if the player wants that', () => {
  const choice = { opponent: 3, colour: 'black' } as const;
  expect(beginGame({ ...choice, halts: true }, 'a1b2', 1500).beginning.halts).toBe(true);
  expect(beginGame({ ...choice, halts: false }, 'a1b2', 1500).beginning.halts).toBe(false);
});

test('White and Black are drawn equally often, and the same lot always gives the same', () => {
  const drawn = (lot: string) =>
    beginGame({ opponent: 1, colour: 'random' }, lot, 1500).beginning.player;
  const lots = Array.from({ length: 1000 }, (_, i) => `game ${i}`);
  const all = lots.map(drawn);
  expect(lots.map(drawn)).toEqual(all);
  // That it is off by more than 60 happens once in 6,000.
  const white = all.filter((player) => player === 'white').length;
  expect(Math.abs(white - 500)).toBeLessThan(60);
});
