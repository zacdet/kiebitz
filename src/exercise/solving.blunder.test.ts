import { makeFen } from 'chessops/fen';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { ComparingEngine, Finding } from '../engine/engine';
import { pastBlundersIn } from '../game/blunders';
import type { Halt } from '../game/entry';
import { begin, kept, looked, play } from '../game/game.test-support';
import de from '../i18n/de/why';

import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play as playLine } from '../why/play.test-support';
import { sentence } from '../why/sentence';
import { Attempt } from './attempt';
import { move } from './attempt.test-support';
import { askInstead } from './instead';
import { Solving, type Made } from './solving';

// Somebody at a blunder from a game, and the engine that says how good their move is.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

/** A game at Lichess, hkTSBIBg, in which White has just castled. Black can take a knight. */
const start = 'rnbqkb1r/p1p1pppp/8/1p2P3/1npN4/8/PPPPQPPP/RNB1K2R w KQkq - 2 7';

/** What the engine finds after these moves, first at a million positions, then at two. */
const found: Record<string, WrittenFinding[]> = {
  e1g1: [
    { cp: 833, moves: 'd8d4 b1c3 d4g4 f2f3 g4d4 g1h1 b4c2 c3b5 d4d3 b5c7 e8d8 e2d3' },
    { cp: 811, moves: 'd8d4 h2h3 b4c2 e2f3 c7c6 d2d3 d4d5 f3g3 c4d3 b1c3 d5c4 c1d2' },
  ],
  // The blunder of the game.
  'e1g1 b4c2': [
    { cp: -232, moves: 'd4c2 d8d3 e2d1 b8c6 b1c3 c8b7 c3b5 e8c8 c2e1 d3f5 b5a3 f5e4' },
    { cp: -225, moves: 'd4c2 d8d3 e2d1 b8c6 b1c3 c8b7 c3b5 e8c8 e5e6 d3f5 b5c3 f5g6' },
  ],
  // Another way to win the knight. It is nearly as good, but the engine has not said so.
  'e1g1 c7c5': [{ cp: -790, moves: 'd4b5 d8d7 b1c3 b8c6' }],
  // This one gives up a piece as well.
  'e1g1 b4d3': [
    { cp: 150, moves: 'c2d3 c4d3 e2d3 c7c6 b1c3 g7g6 f1e1 f8g7' },
    { cp: 140, moves: 'c2d3 c4d3 e2d3 c7c6 b1c3 g7g6 f1e1 f8g7' },
  ],
};

/** An engine that finds just this, and looks at a thousand positions in a millisecond. */
function engineThatWorks() {
  const at = (line: string) => makeFen(playLine(start, line).position.toSetup());
  const byPosition = new Map(Object.entries(found).map(([line, looks]) => [at(line), looks]));
  const names = new Map(Object.keys(found).map((line) => [at(line), line]));
  const asked: string[] = [];
  const search: ComparingEngine['search'] = (position, nodes, signal) => {
    const key = makeFen(position.toSetup());
    asked.push(`${names.get(key)}: ${nodes / 1e6}`);
    const { promise, resolve } = Promise.withResolvers<Finding | undefined>();
    const finding = byPosition.get(key)![nodes / 1e6 - 1]!;
    const timer = setTimeout(() => resolve(readFinding(finding)), nodes / 1000);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve(undefined);
    });
    return promise;
  };
  const engine: ComparingEngine = {
    search,
    async bestMoves(line, _, nodes, signal) {
      const finding = await search((line as Line).position, nodes, signal);
      return finding ? [finding] : [];
    },
  };
  return { engine, asked };
}

/**
 * Somebody who sees the position again. The game knows the first look at the blunder. It may also
 * have stopped there, with or without a reason.
 */
function sitDown(engine: ComparingEngine, halt?: Pick<Halt, 'lost' | 'missed'>) {
  const [before, blunder] = [found['e1g1']![0]!, found['e1g1 b4c2']![0]!];
  const game = looked(play(begin('black', { start }), 'e1g1 b4c2'), before, blunder);
  const stopped = halt && game.note({ kind: 'halt', move: 'b4c2', cost: 'material', ...halt });
  const [past] = pastBlundersIn(kept('a game', (stopped ?? game).entries));
  const made: Made[] = [];
  const player = new Solving(Attempt.atBlunder(past!), askInstead(past!, engine), {
    onchange: () => {},
    onresult: (result) => made.push(result),
  });
  player.start();
  return { player, made };
}

/** The player sees the last move of the opponent, thinks for so long and then makes theirs. */
async function moves(player: Solving, uci: string, time = 7000) {
  while (player.attempt.phase === 'opponent') await vi.advanceTimersToNextTimerAsync();
  await after(time);
  player.play(move(uci));
}

const says = ({ attempt }: Solving) => attempt.why?.reason && sentence(attempt.why.reason, de);

/** Lets the time run until the board shows this. */
async function until(player: Solving, phase: Attempt['phase']) {
  while (player.attempt.phase !== phase) await vi.advanceTimersToNextTimerAsync();
}

test('the best move solves it at once, and then comes what the blunder has missed', async () => {
  const { player, made } = sitDown(engineThatWorks().engine);
  await moves(player, 'd8d4');
  expect(made).toEqual([{ solved: true, duration: 7000 }]);
  await after(1000);
  expect(player.attempt.phase).toBe('solution');
  expect(says(player)).toBe('Du konntest den ungedeckten Springer schlagen.');
  player.end();
});

test('another good move counts once the engine has looked at it, but the time does not', async () => {
  const { engine, asked } = engineThatWorks();
  const { player, made } = sitDown(engine);
  await moves(player, 'c7c5');
  await after(999);
  expect(player.attempt.status).toBe('checking');
  expect(made).toEqual([]);
  await after(1);
  expect(player.attempt.status).toBe('solved');
  expect(made).toEqual([{ solved: true, duration: 7000 }]);
  // What the game knows already, nobody has to find once more.
  expect(asked).toEqual(['e1g1: 2', 'e1g1 b4c2: 2', 'e1g1 c7c5: 1']);
  player.end();
});

test('a bad move counts as well, and then comes the reply with what it loses', async () => {
  const { player, made } = sitDown(engineThatWorks().engine);
  await moves(player, 'b4d3');
  await after(1000);
  expect(player.attempt.status).toBe('failed');
  const wrongMove = { ply: 1, move: 'b4d3' };
  expect(made).toEqual([{ solved: false, duration: 7000, wrongMove }]);
  await until(player, 'reply');
  await after(1200);
  expect(player.attempt.cost).toBe('material');
  expect(player.attempt.awaitsReason).toBe(true);
  await after(3000);
  expect(says(player)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
  await until(player, 'player');
  player.reveal();
  expect(says(player)).toBe('Du konntest den ungedeckten Springer schlagen.');
  await after(60_000);
  expect(made, 'only the first move counts').toHaveLength(1);
  player.end();
});

test('whoever makes the same blunder again reads what it loses, and only once', async () => {
  const { engine, asked } = engineThatWorks();
  const { player, made } = sitDown(engine);
  await moves(player, 'b4c2');
  expect(made).toEqual([{ solved: false, duration: 7000, wrongMove: { ply: 1, move: 'b4c2' } }]);
  await until(player, 'reply');
  await after(1200);
  expect(says(player)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
  expect(asked).toEqual(['e1g1: 2', 'e1g1 b4c2: 2']);
  player.end();
});

describe('whoever makes the blunder again after another wrong move', () => {
  const newSquare = 'Dein Springer wird auf dem neuen Feld geschlagen.';

  /** What the app says next to the reply, and what the engine had to look at for that. */
  async function again(halt?: Pick<Halt, 'lost' | 'missed'>) {
    const { engine, asked } = engineThatWorks();
    const { player } = sitDown(engine, halt);
    await moves(player, 'b4d3');
    await until(player, 'reply');
    await after(4200);
    expect(says(player), 'the other move has a reason of its own').toBe(newSquare);
    await until(player, 'player');
    asked.length = 0;
    player.play(move('b4c2'));
    await until(player, 'reply');
    await after(3000);
    player.end();
    return { asked, says: says(player) };
  }

  test('reads what the game has said when it has stopped there', async () => {
    // By now, the engine would find something else.
    const lost: Halt['lost'] = { kind: 'threatened', says: 'threatened', pieces: ['rook'] };
    expect(await again({ lost })).toEqual({
      asked: [],
      says: 'Das drohte schon vorher: Dein Turm fällt.',
    });
  });

  test.each([
    ['the game has not stopped', undefined],
    ['the player went on before it had found anything', {}],
  ])('has the engine look for a reason if %s', async (_, halt) => {
    expect(await again(halt)).toEqual({ asked: ['e1g1: 2', 'e1g1 b4c2: 2'], says: newSquare });
  });
});

describe('whoever moves before the reason is there', () => {
  test('does not wait for that until their move is checked', async () => {
    const { engine, asked } = engineThatWorks();
    const { player, made } = sitDown(engine);
    await moves(player, 'c7c5', 1000);
    await after(1000);
    expect(made).toEqual([{ solved: true, duration: 1000 }]);
    // After that the engine begins anew.
    expect(asked).toEqual(['e1g1: 2', 'e1g1 c7c5: 1', 'e1g1: 2']);
    expect(player.attempt.awaitsReason).toBe(true);
    await after(4000);
    expect(player.attempt.awaitsReason).toBe(false);
    await until(player, 'solution');
    expect(says(player)).toBe('Du konntest den ungedeckten Springer schlagen.');
    player.end();
  });
});

test('without an engine nothing counts, until the player asks for help', async () => {
  const none: ComparingEngine = {
    search: async () => undefined,
    bestMoves: async () => [],
  };
  const { player, made } = sitDown(none);
  await moves(player, 'b4d3');
  await after(60_000);
  expect(player.attempt.status).toBe('noEngine');
  expect(made).toEqual([]);
  player.hint();
  expect(made).toEqual([{ solved: false, duration: 7000 }]);
  await moves(player, 'd8d4', 0);
  await after(60_000);
  expect(made).toHaveLength(1);
  player.end();
});
