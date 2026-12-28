import type { Color } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { ComparingEngine, Finding } from '../engine/engine';
import type { Entry } from './entry';
import { allMoves, begin, engineThat, move } from './game.test-support';
import { Playing } from './playing';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

/** What the opponent plays, by the moves before. */
const answers: Record<string, string> = {
  '': 'd2d4',
  e2e4: 'e7e5',
  d2d4: 'd7d5',
  'e2e4 e7e5 g1f3': 'b8c6',
  'e2e4 e7e5 g1f3 b8c6 f1b5': 'a7a6',
  'd2d4 g8f6': 'c2c4',
};

/** Somebody at a game against an opponent who knows these answers, and needs so long for each. */
function sitDown(
  player: Color,
  { needs = 0, works = true } = {},
  inBackground?: ComparingEngine['bestMoves'],
) {
  const state = { needs, works, searches: 0 };
  const engine = engineThat((_line, _count, _nodes, signal) => {
    state.searches++;
    const { promise, resolve } = Promise.withResolvers<Finding[]>();
    const answer = move(answers[moves().join(' ')]!);
    const timer = setTimeout(
      () => resolve(state.works ? [{ moves: [answer], score: { cp: 0 } }] : []),
      state.needs,
    );
    signal!.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve([]);
    });
    return promise;
  }, inBackground);
  const seen: { moves: number; isStuck: boolean }[] = [];
  const playing = new Playing(begin(player), engine, ({ game, isStuck }) =>
    seen.push({ moves: game.line.ply, isStuck }),
  );
  const moves = () => playing.game.line.first().rest.map(makeUci);
  playing.start();
  return { engine: state, moves, playing, seen };
}

test('the opponent never moves at once, but not much later either', async () => {
  const { moves, playing, seen } = sitDown('white');
  playing.play(move('e2e4'));
  expect(moves(), 'the move of the player is there right away').toEqual(['e2e4']);
  await after(499);
  expect(moves()).toEqual(['e2e4']);
  await after(251);
  expect(moves()).toEqual(['e2e4', 'e7e5']);
  expect(seen, 'there is something to see from the start on').toEqual([
    { moves: 0, isStuck: false },
    { moves: 1, isStuck: false },
    { moves: 2, isStuck: false },
  ]);
});

test('it is the opponent that the player has chosen', () => {
  const depths: unknown[] = [];
  const engine = engineThat(async (_line, _count, _nodes, _signal, depth) => {
    depths.push(depth);
    return [];
  });
  for (const number of [5, 6, 7, 8]) {
    const game = begin('black', { opponent: { number, version: 0 } });
    new Playing(game, engine, () => {}).start();
  }
  // Each looks further ahead than the one before, and the last one as far as it gets.
  expect(depths).toEqual([2, 4, 6, undefined]);
});

test('when it has to think for longer, it moves as soon as it knows how', async () => {
  const { moves, playing } = sitDown('white', { needs: 3000 });
  playing.play(move('e2e4'));
  await after(2999);
  expect(moves()).toEqual(['e2e4']);
  await after(1);
  expect(moves()).toEqual(['e2e4', 'e7e5']);
});

test('with Black, the player waits for the first move', async () => {
  const { moves, playing } = sitDown('black');
  playing.play(move('d2d4'));
  expect(moves(), 'these are not the pieces of the player').toEqual([]);
  await after(750);
  expect(moves()).toEqual(['d2d4']);
  playing.play(move('g8f6'));
  await after(750);
  expect(moves()).toEqual(['d2d4', 'g8f6', 'c2c4']);
});

test('while it is the turn of the player, the engine looks at every position once and rests', async () => {
  const looks: number[] = [];
  const { engine, playing } = sitDown('white', {}, async (asked) => {
    const { ply, position } = asked as Line;
    looks.push(ply);
    // It finds that both sides stand equally well.
    return [{ moves: [move(allMoves(position)[0]!)], score: { cp: 0 } }];
  });
  await after(0);
  expect(looks).toEqual([0]);
  playing.play(move('e2e4'));
  await after(750);
  expect(looks).toEqual([0, 1, 2]);
  expect(vi.getTimerCount()).toBe(0);
  await after(3_600_000);
  expect(looks).toHaveLength(3);
  expect(engine.searches, 'and the opponent has moved once').toBe(1);
});

test('the opponent does not answer a move that is taken back, and later plays the same', async () => {
  const { engine, moves, playing } = sitDown('white', { needs: 3000 });
  playing.play(move('e2e4'));
  await after(1000);
  playing.takeBack();
  expect(moves()).toEqual([]);
  expect(vi.getTimerCount(), 'the opponent thinks no more').toBeLessThanOrEqual(1);
  await after(10_000);
  expect(moves()).toEqual([]);

  playing.play(move('e2e4'));
  await after(3000);
  expect(moves()).toEqual(['e2e4', 'e7e5']);
  expect(engine.searches).toBe(2);
});

test('the opponent always answers the move that is there now', async () => {
  const { moves, playing, seen } = sitDown('white', { needs: 3000 });
  playing.play(move('e2e4'));
  await after(1000);
  playing.takeBack();
  playing.play(move('d2d4'));
  await after(2999);
  expect(moves(), 'the answer to the first move would be possible here, too').toEqual(['d2d4']);
  await after(1);
  expect(moves()).toEqual(['d2d4', 'd7d5']);
  expect(
    seen.filter(({ isStuck }) => isStuck),
    'the engine works',
  ).toEqual([]);
});

test('after the player has resigned, the opponent does not move any more', async () => {
  const { moves, playing } = sitDown('white', { needs: 3000 });
  playing.play(move('e2e4'));
  await after(1000);
  playing.resign();
  expect(playing.game.end?.by).toBe('resignation');
  await after(10_000);
  expect(moves()).toEqual(['e2e4']);
});

test('while nobody looks, the opponent waits', async () => {
  const { engine, moves, playing } = sitDown('white');
  playing.play(move('e2e4'));
  playing.leave();
  await after(10_000);
  expect(moves()).toEqual(['e2e4']);
  playing.start();
  await after(750);
  expect(moves()).toEqual(['e2e4', 'e7e5']);
  expect(engine.searches).toBe(2);
});

test('if the engine does not work, it says so, and there is a way on', async () => {
  const { engine, moves, playing, seen } = sitDown('white', { works: false });
  playing.play(move('e2e4'));
  await after(750);
  expect(moves()).toEqual(['e2e4']);
  expect(seen.at(-1)).toEqual({ moves: 1, isStuck: true });

  playing.retry();
  expect(seen.at(-1), 'it may work now').toEqual({ moves: 1, isStuck: false });
  await after(750);
  expect(seen.at(-1)).toEqual({ moves: 1, isStuck: true });

  playing.leave();
  playing.start();
  expect(seen.at(-1), 'whoever comes back need not ask for it').toEqual({
    moves: 1,
    isStuck: false,
  });
  await after(750);
  expect(seen.at(-1)).toEqual({ moves: 1, isStuck: true });

  playing.takeBack();
  expect(seen.at(-1)).toEqual({ moves: 0, isStuck: false });

  engine.works = true;
  playing.play(move('e2e4'));
  await after(750);
  expect(moves()).toEqual(['e2e4', 'e7e5']);
});

test('every move says how long it took, without the time that the player was away', async () => {
  const { playing } = sitDown('white', { needs: 2000 });
  await after(5000);
  playing.play(move('e2e4'));
  await after(2000);
  await after(3000);
  playing.leave();
  await after(60_000);
  playing.start();
  await after(4000);
  playing.play(move('g1f3'));
  await after(2000 + 1000);
  playing.play(move('f1b5'));
  const durations = playing.game.entries
    .filter((entry): entry is Extract<Entry, { kind: 'move' }> => entry.kind === 'move')
    .map(({ duration }) => duration);
  expect(durations).toEqual([5000, 2000, 7000, 2000, 1000]);
});
