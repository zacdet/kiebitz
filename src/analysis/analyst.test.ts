import type { Chess } from 'chessops/chess';
import { expect, test } from 'vitest';
import type { ComparingEngine, Finding } from '../engine/engine';
import { readFinding } from '../why/cases.test-support';
import { position } from '../why/play.test-support';
import { Analyst, type Analysis } from './analyst';

/** An engine that tells what it was asked, and finds what a test wants. */
class Searches implements ComparingEngine {
  readonly asked: { count: number; nodes: number; find: (found: Finding[]) => void }[] = [];

  bestMoves(_: Chess, count: number, nodes: number, signal?: AbortSignal): Promise<Finding[]> {
    return new Promise((find) => {
      this.asked.push({ count, nodes, find });
      signal?.addEventListener('abort', () => find([]));
    });
  }

  search(): never {
    throw new Error('It is asked for several moves only.');
  }
}

const start = position('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
const soon = [readFinding({ cp: 30, moves: 'e2e4 e7e5' })];
const later = [readFinding({ cp: 25, moves: 'd2d4 g8f6' })];

const settled = () => new Promise((done) => setTimeout(done));

test('a position is looked at twice: for a first answer at once, then thoroughly', async () => {
  const engine = new Searches();
  const told: Analysis[] = [];
  void new Analyst(engine).analyse(start, new AbortController().signal, (it) => told.push(it));
  expect(engine.asked).toMatchObject([{ count: 3, nodes: 100_000 }]);

  engine.asked[0]!.find(soon);
  await settled();
  expect(told).toEqual([{ moves: soon, isFinal: false }]);
  expect(engine.asked[1]).toMatchObject({ count: 3, nodes: 3_000_000 });

  engine.asked[1]!.find(later);
  await settled();
  expect(told[1]).toEqual({ moves: later, isFinal: true });
  expect(engine.asked, 'then it rests').toHaveLength(2);
});

test('whoever goes on to another position hears nothing more about this one', async () => {
  const engine = new Searches();
  const told: Analysis[] = [];
  const goesOn = new AbortController();
  void new Analyst(engine).analyse(start, goesOn.signal, (it) => told.push(it));
  engine.asked[0]!.find(soon);
  await settled();
  goesOn.abort();
  await settled();
  expect(told).toHaveLength(1);
});

test('a position that is done is not looked at again', async () => {
  const engine = new Searches();
  const analyst = new Analyst(engine);
  const look = (from: Chess, signal = new AbortController().signal) => {
    const told: Analysis[] = [];
    void analyst.analyse(from, signal, (it) => told.push(it));
    return told;
  };
  look(start);
  engine.asked[0]!.find(soon);
  await settled();
  engine.asked[1]!.find(later);
  await settled();
  expect(look(start.clone()), 'at once').toEqual([{ moves: later, isFinal: true }]);
  expect(engine.asked).toHaveLength(2);

  // Another one is, and so is one that was left too early.
  const other = position('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1');
  const leaves = new AbortController();
  look(other, leaves.signal);
  engine.asked[2]!.find(soon);
  await settled();
  leaves.abort();
  await settled();
  look(other);
  expect(engine.asked.map(({ nodes }) => nodes)).toEqual([
    100_000, 3_000_000, 100_000, 3_000_000, 100_000,
  ]);
});

test('without a second finding the first one stays, and the next look tries again', async () => {
  const engine = new Searches();
  const analyst = new Analyst(engine);
  const told: Analysis[] = [];
  const look = () =>
    void analyst.analyse(start, new AbortController().signal, (it) => told.push(it));
  look();
  engine.asked[0]!.find(soon);
  await settled();
  engine.asked[1]!.find([]);
  await settled();
  expect(told.at(-1)).toEqual({ moves: soon, isFinal: true });

  look();
  expect(engine.asked).toHaveLength(3);
});

test('if the engine does not work, there are no moves in the end', async () => {
  const engine = new Searches();
  const told: Analysis[] = [];
  void new Analyst(engine).analyse(start, new AbortController().signal, (it) => told.push(it));
  engine.asked[0]!.find([]);
  await settled();
  engine.asked[1]!.find([]);
  await settled();
  expect(told.at(-1)).toEqual({ moves: [], isFinal: true });
});
