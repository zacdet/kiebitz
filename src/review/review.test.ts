import { INITIAL_FEN } from 'chessops/fen';
import { describe, expect, test } from 'vitest';
import { play, position } from '../why/play.test-support';
import { foundIn } from './cases.test-support';
import { phaseAt } from './phases';
import { review, type Verdict } from './review';

/** What the review says about these moves, if the engine finds this after them, for White. */
const reviewed = (moves: string, found: string, firstChoices: number[] = []) =>
  review(play(INITIAL_FEN, moves), foundIn({ moves, found, firstChoices }));

describe('a move counts', () => {
  /** How the second move of White counts. That is how good the position was before and after it. */
  const verdict = (before: string, after: string, firstChoices: number[] = []) =>
    reviewed('e2e4 e7e5 g1f3', `0 ${before} ${after}`, firstChoices).verdicts[3];

  // Worked out by hand, from the formula for the winning chances.
  test.each<[string, string, Verdict | undefined]>([
    ['0', '-54', undefined],
    ['0', '-55', 'inaccuracy'],
    ['0', '-110', 'inaccuracy'],
    ['0', '-111', 'mistake'],
    ['0', '-168', 'mistake'],
    ['0', '-169', 'blunder'],
    ['0', '300', undefined],
    // 6.8 points, and only 4.6 if ten pawns were the most that counts.
    ['1600', '700', 'inaccuracy'],
  ])('from 5, 10 and 15 points on: from %s to %s, it is %s', (before, after, expected) => {
    expect(verdict(before, after)).toBe(expected);
  });

  test.each<[string, string, Verdict | undefined]>([
    ['300', '#-4', 'blunder'],
    ['-700', '#-4', 'blunder'],
    ['-701', '#-4', 'mistake'],
    ['-999', '#-4', 'mistake'],
    ['-1000', '#-4', 'inaccuracy'],
    ['#-6', '#-4', undefined],
  ])('for less if the position was bad before a mate: from %s to %s, it is %s', (...one) => {
    const [before, after, expected] = one;
    expect(verdict(before, after)).toBe(expected);
  });

  test.each<[string, string, Verdict | undefined]>([
    ['#4', '-300', 'blunder'],
    ['#4', '700', 'blunder'],
    ['#4', '701', 'mistake'],
    ['#4', '999', 'mistake'],
    ['#4', '1000', 'inaccuracy'],
    ['#4', '#-4', 'blunder'],
    ['#4', '#9', undefined],
  ])('for less if it wins without the mate as well: from %s to %s, it is %s', (...one) => {
    const [before, after, expected] = one;
    expect(verdict(before, after)).toBe(expected);
  });

  test.each([
    ['-300', '#4'],
    ['#-4', '-300'],
    ['#-4', '#4'],
  ])('for nothing if a mate makes it better: from %s to %s', (before, after) => {
    expect(verdict(before, after)).toBeUndefined();
  });

  test('for nothing if the engine would have made it as well', () => {
    expect(verdict('0', '-300', [2])).toBeUndefined();
    expect(verdict('#4', '0', [2])).toBeUndefined();
  });

  test('for nothing as long as the engine has not looked at both positions', () => {
    expect(verdict('0', '?')).toBeUndefined();
    expect(verdict('?', '-300')).toBeUndefined();
  });

  test('from the first one on', () => {
    expect(reviewed('g2g4', '-200').verdicts).toEqual([undefined, 'blunder']);
  });
});

describe('the curve', () => {
  test('shows the winning chances of White, and nothing where nobody knows them', () => {
    const { chances } = reviewed('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6', '100 ? -100 1200 #7 #-7');
    // The first one is what Lichess takes for the start of a game.
    expect(chances.map((chance) => chance?.toFixed(1))).toEqual([
      '51.4',
      '59.1',
      undefined,
      '40.9',
      // For the accuracy, this counts like ten pawns, and so does a mate. That would be 97.5.
      '98.8',
      '100.0',
      '0.0',
    ]);
  });

  test('ends where the board says, without the engine', () => {
    const mate = 'f2f3 e7e5 g2g4 d8h4';
    expect(reviewed(mate, '-50 -60 #-1').chances.at(-1)).toBe(0);
    const repetition = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8';
    expect(reviewed(repetition, '20 20 20 20 20 20 20').chances.at(-1)).toBe(50);
  });

  test('begins with what the engine finds if a game begins with another position', () => {
    const game = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1';
    const line = play(game, 'e8e7');
    const found = { score: { cp: -300 }, moves: [] };
    expect(review(line, ({ ply }) => (ply === 0 ? found : undefined)).chances).toEqual([
      expect.closeTo(75.1, 1),
      undefined,
    ]);
    expect(position(game).turn).toBe('black');
  });
});

describe('the accuracy', () => {
  test('is not there before the engine has looked at every position', () => {
    const nobody = { white: {}, black: {} };
    expect(reviewed('e2e4 e7e5 g1f3', '30 ? 30').accuracy).toEqual(nobody);
    expect(reviewed('e2e4 e7e5 g1f3', '30 30').accuracy).toEqual(nobody);
  });

  test('says nothing about the move that gives mate', () => {
    const { accuracy } = reviewed('f2f3 e7e5 g2g4 d8h4', '-50 -60 #-1');
    expect(accuracy).toEqual(reviewed('f2f3 e7e5 g2g4', '-50 -60 #-1').accuracy);
    expect(accuracy.black.game).toBe(100);
    expect(accuracy.white.game).toBeLessThan(50);
  });

  test('says nothing about a game of a single move', () => {
    expect(reviewed('e2e4', '30').accuracy).toEqual({ white: {}, black: {} });
  });

  test('is that of the endgame alone if a game begins there', () => {
    const line = play('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4 e8e7 e1e2');
    const { accuracy, phases } = review(line, () => ({ score: { cp: 0 }, moves: [] }));
    expect(phases).toEqual({ endgame: 0 });
    const perfect = { game: 100, endgame: 100 };
    expect(accuracy).toEqual({ white: perfect, black: perfect });
  });
});

test('a move belongs to the phase that has begun with it', () => {
  const phasesIn = (phases: Parameters<typeof phaseAt>[0]) =>
    [0, 9, 10, 29, 30].map((ply) => phaseAt(phases, ply));
  expect(phasesIn({ middlegame: 10, endgame: 30 })).toEqual([
    'opening',
    'opening',
    'middlegame',
    'middlegame',
    'endgame',
  ]);
  expect(phasesIn({ endgame: 30 })).toEqual([...Array(4).fill('opening'), 'endgame']);
  expect(phasesIn({})).toEqual(Array(5).fill('opening'));
});
