import type { Color } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ComparingEngine, Finding } from '../engine/engine';
import type { Entry } from './entry';
import { begin, move } from './game.test-support';
import { Playing } from './playing';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

/** What the opponent answers, by the moves before. */
const replies: Record<string, string> = {
  '': 'd2d4',
  e2e4: 'e7e5',
  d2d4: 'd7d5',
  'e2e4 e7e5 g1f3': 'b8c6',
  'd2d4 g8f6': 'c2c4',
};

/** Somebody at a game against an opponent who knows these replies, and needs so long for each. */
function sitDown(player: Color, { needs = 0, works = true } = {}) {
  const state = { needs, works, searches: 0 };
  const engine: ComparingEngine = {
    search: () => Promise.reject(new Error('Nobody needs a single move.')),
    bestMoves: (_line, _count, _nodes, signal) => {
      state.searches++;
      const { promise, resolve } = Promise.withResolvers<Finding[]>();
      const reply = move(replies[moves().join(' ')]!);
      const timer = setTimeout(
        () => resolve(state.works ? [{ moves: [reply], score: { cp: 0 } }] : []),
        state.needs,
      );
      signal!.addEventListener('abort', () => {
        clearTimeout(timer);
        resolve([]);
      });
      return promise;
    },
  };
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

test('as long as it is the turn of the player, nothing happens at all', async () => {
  const { engine, playing } = sitDown('white');
  expect(vi.getTimerCount()).toBe(0);
  playing.play(move('e2e4'));
  await after(750);
  expect(vi.getTimerCount()).toBe(0);
  await after(3_600_000);
  expect(engine.searches).toBe(1);
});

test('a move that is taken back gets no reply, and later the same one as before', async () => {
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

test('the reply is always one to the move that is there now', async () => {
  const { moves, playing, seen } = sitDown('white', { needs: 3000 });
  playing.play(move('e2e4'));
  await after(1000);
  playing.takeBack();
  playing.play(move('d2d4'));
  await after(2999);
  expect(moves(), 'the reply to the first move would be possible here, too').toEqual(['d2d4']);
  await after(1);
  expect(moves()).toEqual(['d2d4', 'd7d5']);
  expect(
    seen.filter(({ isStuck }) => isStuck),
    'the engine works',
  ).toEqual([]);
});

test('whoever resigns gets no reply any more', async () => {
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
  playing.end();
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

  playing.end();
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
  playing.end();
  await after(60_000);
  playing.start();
  await after(4000);
  playing.play(move('g1f3'));
  const durations = playing.game.entries
    .filter((entry): entry is Extract<Entry, { kind: 'move' }> => entry.kind === 'move')
    .map(({ duration }) => duration);
  expect(durations).toEqual([5000, 2000, 7000]);
});
