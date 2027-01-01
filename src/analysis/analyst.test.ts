import type { Chess } from 'chessops/chess';
import { describe, expect, test } from 'vitest';
import type { ComparingEngine, Finding, SharedEngine } from '../engine/engine';
import type { Rest } from '../progress/rests';
import { readFinding } from '../why/cases.test-support';
import { position } from '../why/play.test-support';
import { Analyst, type Analysis } from './analyst';

const search = (): never => {
  throw new Error('It is asked for several moves only.');
};

/** An engine that tells what it was asked, and finds what a test wants. */
class Searches implements SharedEngine {
  readonly asked: { count: number; nodes: number; find: (found: Finding[]) => void }[] = [];
  /** How many positions these were, and whatever else has happened to it in between. */
  readonly steps: string[] = [];
  worked = 0;
  readonly search = search;
  /** Nobody asks it for anything there. That only loads it. */
  readonly inBackground: ComparingEngine = {
    search,
    bestMoves: async () => {
      this.steps.push('load');
      return soon;
    },
  };

  bestMoves(_: Chess, count: number, nodes: number, signal?: AbortSignal): Promise<Finding[]> {
    this.steps.push(`${nodes}`);
    return new Promise((find) => {
      this.asked.push({ count, nodes, find });
      signal?.addEventListener('abort', () => find([]));
    });
  }

  unload(): void {
    this.steps.push('unload');
    this.worked = 0;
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

describe('while somebody thinks', () => {
  /** Nothing happens until the test says that the time is over. */
  function open() {
    const engine = new Searches();
    let goOn = () => {};
    const analyst = new Analyst(engine, (milliseconds) => {
      engine.steps.push(`rest ${milliseconds}`);
      return new Promise((done) => (goOn = done));
    });
    const look = async () => {
      const goesOn = new AbortController();
      void analyst.analyse(start, goesOn.signal, () => {});
      for (const search of engine.asked) search.find(soon);
      await settled();
      for (const search of engine.asked) search.find(later);
      await settled();
      return () => goesOn.abort();
    };
    return { engine, look, goOn: () => (goOn(), settled()) };
  }

  test('the engine is unloaded, also at a position that is known', async () => {
    const { engine, look, goOn } = open();
    const leave = await look();
    expect(engine.steps).toEqual(['100000', '3000000', 'rest 5000']);
    await goOn();
    expect(engine.steps.slice(3)).toEqual(['unload']);
    leave();
    await look();
    await goOn();
    expect(engine.steps.slice(4)).toEqual(['rest 5000', 'unload']);
  });

  test('it stays for whoever has gone on by then', async () => {
    const { engine, look, goOn } = open();
    const leave = await look();
    leave();
    await goOn();
    expect(engine.steps).toEqual(['100000', '3000000', 'rest 5000']);
  });
});

describe('an engine that has worked for long', () => {
  /** Somebody looks at positions, and the engine is not far from what is too much for WebKit. */
  function open(rest: Rest = async () => {}) {
    const engine = new Searches();
    engine.worked = 17_000_000;
    const analyst = new Analyst(engine, (milliseconds) => {
      engine.steps.push(`rest ${milliseconds}`);
      return rest(milliseconds);
    });
    const told: Analysis[] = [];
    const look = (at: Chess) => {
      const goesOn = new AbortController();
      void analyst.analyse(at, goesOn.signal, (it) => told.push(it));
      return () => goesOn.abort();
    };
    return { engine, look, told };
  }

  const other = position('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1');

  test('starts anew before the thorough look, and the first answer does not wait for that', async () => {
    const { engine, look, told } = open();
    look(start);
    await settled();
    expect(engine.steps).toEqual(['100000']);
    engine.asked[0]!.find(soon);
    await settled();
    expect(told).toEqual([{ moves: soon, isFinal: false }]);
    const anew = ['unload', 'rest 1500', 'load', 'rest 1000'];
    expect(engine.steps.slice(1)).toEqual([...anew, '3000000']);
  });

  test('starts only once, also for somebody who goes on in the meantime', async () => {
    let goOn = () => {};
    const { engine, look } = open(() => new Promise<void>((done) => (goOn = done)));
    const leave = look(start);
    await settled();
    engine.asked[0]!.find(soon);
    await settled();
    leave();
    look(other);
    await settled();
    expect(engine.steps).toEqual(['100000', 'unload', 'rest 1500']);
    goOn();
    await settled();
    expect(engine.steps.slice(3), 'it has to be loaded first').toEqual(['load', 'rest 1000']);
    goOn();
    await settled();
    expect(engine.steps.slice(5), 'and this is about the other position').toEqual(['100000']);
  });

  test('is not loaded again once nobody waits for it', async () => {
    let goOn = () => {};
    const { engine, look } = open(() => new Promise<void>((done) => (goOn = done)));
    const leave = look(start);
    await settled();
    engine.asked[0]!.find(soon);
    await settled();
    leave();
    goOn();
    await settled();
    expect(engine.steps).toEqual(['100000', 'unload', 'rest 1500']);
    look(other);
    await settled();
    expect(engine.steps.at(-1), 'until somebody does').toBe('100000');
  });
});
