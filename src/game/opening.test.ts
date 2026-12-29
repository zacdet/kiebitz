import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import { GLANCE } from '../blunder/examine';
import { openings } from '../openings/openings.test-support';
import { evaluationsOf } from './evaluation';
import type { Game } from './game';
import { allMoves, begin, move, play } from './game.test-support';
import { openingIn, stepsOf } from './opening';

/** What the engine has found after so many half-moves, for the side to move. */
function found(game: Game, scores: Record<number, number>): Game {
  const looks = Object.entries(scores).map(([ply, cp]) => {
    const ask = game.line.at(Number(ply));
    const best = ask.rest[0] ?? move(allMoves(ask.position)[0]!);
    return { ask, nodes: GLANCE, finding: { score: { cp }, moves: [best] } };
  });
  return evaluationsOf(looks).reduce((game, evaluation) => game.note(evaluation), game);
}

const inOneLine = (text: string) => text.trim().split(/\s+/).join(' ');

/**
 * Two games from Lichess, `zFkwejSe` and `yEj9aYTH`. There, the middlegame begins after 13 and after
 * 16 half-moves, and these are the scores around that. The chances come from the formula of Lichess,
 * worked out by hand.
 */
const games: [moves: string, scores: Record<number, number>, chances: Record<Color, number>][] = [
  [
    'e2e4 e7e5 f1c4 c7c5 d1f3 f7f6 f3c3 b7b6 g1f3 a7a5 e1g1 a8a6 c4a6 b8a6 c3c4 f6f5',
    { 12: 498, 13: -171, 14: 317 },
    { white: 65.2, black: 34.8 },
  ],
  [
    'e2e4 e7e5 g1f3 b8c6 f1b5 d7d6 d2d4 a7a6 b5a4 b7b5 a4b3 e5d4 f3d4 c6d4 d1d4 d8f6 b3d5 f6d4',
    { 15: 406, 16: 121, 17: 717 },
    { white: 61, black: 39 },
  ],
];

test.each(games)('it says how well the player stood after it: %s', (moves, scores, expected) => {
  for (const player of ['white', 'black'] as const) {
    const { chances } = openingIn(found(play(begin(player), moves), scores));
    expect(chances).toBeCloseTo(expected[player], 1);
  }
});

test('it says nothing about that if nobody knows it', () => {
  const [moves, { 13: _, ...others }] = games[0]!;
  const game = play(begin('white'), moves);
  expect(openingIn(game).chances).toBeUndefined();
  expect(openingIn(found(game, others)).chances).toBeUndefined();
});

test('there is nothing to say if the game was over before', () => {
  const short = play(begin('white'), 'e2e4 c7c5 g1f3').resign();
  // Even if the engine has looked at every position of it
  const opening = openingIn(found(short, { 0: 30, 1: -25, 2: 35, 3: -30 }));
  expect(opening).toEqual({ moves: 'e2e4 c7c5 g1f3' });
});

test('what was taken back does not count', () => {
  const game = play(play(begin('white'), 'e2e4 c7c5 g1f3 d7d6').takeBack().takeBack(), 'd2d4 d7d5');
  expect(openingIn(game).moves).toBe('d2d4 d7d5');
});

/** No position with a name has fewer pieces than this one, after 28 half-moves. */
const orthodox = inOneLine(`
  d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7 a1c1 c7c6
  f1d3 d5c4 d3c4 f6d5 g5e7 d8e7 e1g1 d5c3 c1c3 e6e5 d4e5 d7e5 f3e5 e7e5`);

test('it keeps the moves as long as there may still be a name for the position', () => {
  const game = play(begin('white'), `${orthodox} d1b3 b7b5 c4f7 f8f7 a2a4 b5a4`);
  const opening = openingIn(game);
  expect(opening.moves).toBe(`${orthodox} d1b3 b7b5`);
  const name = "Queen's Gambit Declined: Orthodox Defense, Classical Variation";
  expect(openings.of(stepsOf(opening.moves))?.name).toBe(name);
});

test('the moves lead through the same positions once more', () => {
  const game = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1 f8c5');
  const { moves } = openingIn(game);
  const lastMoves = [...stepsOf(moves)].map(({ lastMove }) => lastMove);
  // In both, the king castles onto the rook.
  expect(lastMoves).toEqual(game.line.steps().map(({ lastMove }) => lastMove));
  expect(openings.of(stepsOf(moves))).toEqual(openings.of(game.line.steps()));
});

test.each([
  ['', 0],
  ['e2e4 e7e5 e4e5 g1f3', 2],
  ['e2e4 nonsense', 1],
])('whatever is no move ends it: %s', (moves, count) => {
  expect([...stepsOf(moves)]).toHaveLength(count + 1);
});
