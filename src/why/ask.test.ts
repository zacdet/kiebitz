import { makeFen } from 'chessops/fen';
import { parseSquare } from 'chessops/util';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { askAbout, isWorthTheWait, PATIENCE, type Answer } from './ask';
import cases from './cases.json';
import { gameUpTo, readFinding, solutionOf, type Case } from './cases.test-support';
import { reasonFor, type Missed } from './reason';

/** Stands in for the engine. The tests say when a search ends, and what it finds. */
class Searches implements Engine {
  readonly all: {
    fen: string;
    nodes: number;
    signal?: AbortSignal;
    end: (finding?: Finding) => Promise<void>;
  }[] = [];

  constructor(public hasToLoad = false) {}

  search: Engine['search'] = (position, nodes, signal) => {
    const { promise, resolve } = Promise.withResolvers<Finding | undefined>();
    const end = async (finding?: Finding) => {
      this.hasToLoad = false;
      resolve(finding);
      // Whoever has waited for it has gone on by then.
      await new Promise((done) => setTimeout(done));
    };
    this.all.push({ fen: makeFen(position.toSetup()), nodes, signal, end });
    return promise;
  };
}

const example = (id: string) => (cases as Case[]).find(({ puzzle }) => puzzle.id === id)!;

function ask(example: Case, reason?: Missed, engine = new Searches(), about = askAbout) {
  const wrong = gameUpTo(example);
  const told: (Answer | undefined)[] = [];
  const controller = new AbortController();
  const question = { move: wrong, solution: solutionOf(example), reason };
  void about(question, engine, controller.signal, (known) => told.push(known));
  return { searches: engine.all, wrong, told, abort: () => controller.abort() };
}

/** The same, with the reason that the solution alone gives. */
const askWhy = (example: Case) => ask(example, reasonFor(gameUpTo(example), solutionOf(example)));

test('what leads to mate or costs material is known after one search', async () => {
  for (const id of ['yBlB1', 'b4VD1']) {
    const { searches, wrong, told } = ask(example(id));
    const { after, cost } = example(id);
    const fen = makeFen(wrong.position.toSetup());
    expect(searches).toMatchObject([{ fen, nodes: NODES }]);
    await searches[0]!.end(readFinding(after));
    expect(told.map((known) => known?.cost)).toEqual([cost]);
    expect(searches).toHaveLength(1);
  }
});

test('otherwise the board can show the reply while the start of the puzzle is looked at', async () => {
  for (const id of ['KJT33', 'dV1HM']) {
    const { searches, wrong, told } = ask(example(id));
    const { after, start, cost } = example(id);
    await searches[0]!.end(readFinding(after));
    expect(told).toHaveLength(1);
    expect(told[0]!.cost).toBeUndefined();
    expect(told[0]!.line.forward()).not.toBe(told[0]!.line);

    const fen = makeFen(wrong.first().position.toSetup());
    expect(searches.slice(1)).toMatchObject([{ fen, nodes: NODES }]);
    await searches[1]!.end(readFinding(start));
    expect(told.map((known) => known?.cost)).toEqual([undefined, cost]);
    expect(searches).toHaveLength(2);
  }
});

describe('whether the reason still stands', () => {
  const sure = (told: (Answer | undefined)[]) => told.map((known) => known?.isSure);

  test('takes a second look at the wrong move, for twice as long', async () => {
    const one = example('GNcNb');
    const { searches, wrong, told } = askWhy(one);
    await searches[0]!.end(readFinding(one.after));
    expect(told).toMatchObject([{ cost: one.cost }]);
    expect(sure(told), 'that is still open').toEqual([undefined]);

    const fen = makeFen(wrong.position.toSetup());
    expect(searches.slice(1)).toMatchObject([{ fen, nodes: 2 * NODES }]);
    await searches[1]!.end(readFinding(one.deeper));
    expect(told[1]).toEqual({ ...told[0], isSure: true });
    expect(searches).toHaveLength(2);
  });

  test('comes after what the move costs, because the board waits for that', async () => {
    const one = example('W2kmg');
    const { searches, wrong, told } = askWhy(one);
    await searches[0]!.end(readFinding(one.after));
    const fen = makeFen(wrong.first().position.toSetup());
    expect(searches.slice(1)).toMatchObject([{ fen, nodes: NODES }]);
    await searches[1]!.end(readFinding(one.start));
    expect(told).toMatchObject([{ cost: undefined }, { cost: one.cost }]);

    expect(searches.slice(2)).toMatchObject([{ nodes: 2 * NODES }]);
    await searches[2]!.end(readFinding(one.deeper));
    expect(told[2]).toEqual({ ...told[1], isSure: true });
  });

  test('is settled if the first look speaks against it', async () => {
    const one = example('KJT33');
    const { searches, told } = askWhy(one);
    await searches[0]!.end(readFinding(one.after));
    await searches[1]!.end(readFinding(one.start));
    expect(told).toMatchObject([{ isSure: false }, { isSure: false, cost: one.cost }]);
    expect(searches).toHaveLength(2);
  });

  test('is not certain if the second look speaks against it, or finds nothing', async () => {
    const one = example('GNcNb');
    const mateInFive = readFinding({ mate: 5, moves: one.after.moves });
    for (const finding of [mateInFive, undefined]) {
      const { searches, told } = askWhy(one);
      await searches[0]!.end(readFinding(one.after));
      await searches[1]!.end(finding);
      expect(sure(told)).toEqual([undefined, false]);
    }
  });

  test('needs no second look at a mate', async () => {
    const one = example('LQdOc');
    const { searches, told } = askWhy(one);
    await searches[0]!.end(readFinding(one.after));
    expect(told).toMatchObject([{ cost: one.cost, isSure: true }]);
    expect(searches).toHaveLength(1);
  });

  test('does not matter any more once nobody wants to know', async () => {
    const one = example('GNcNb');
    const { searches, told, abort } = askWhy(one);
    await searches[0]!.end(readFinding(one.after));
    abort();
    expect(searches[1]!.signal!.aborted).toBe(true);
    await searches[1]!.end(readFinding(one.deeper));
    expect(told).toHaveLength(1);
  });
});

describe('what the wrong move loses', () => {
  const lost = (told: (Answer | undefined)[]) => told.map((known) => known?.lost);

  test('takes a second look as well', async () => {
    const one = example('y1WjB');
    const { searches, wrong, told } = ask(one);
    await searches[0]!.end(readFinding(one.after));
    expect(told).toMatchObject([{ cost: 'material', lost: 'open' }]);

    const fen = makeFen(wrong.position.toSetup());
    expect(searches.slice(1)).toMatchObject([{ fen, nodes: 2 * NODES }]);
    await searches[1]!.end(readFinding(one.deeper));
    const queen = { says: 'threatened', pieces: ['queen'], about: parseSquare('b3') };
    expect(told[1]).toMatchObject({ ...told[0], lost: queen });
    expect(searches).toHaveLength(2);
  });

  test('is not certain if the second look finds something else, or nothing', async () => {
    const one = example('6NtaD');
    for (const finding of [readFinding(one.deeper), undefined]) {
      const { searches, told } = ask(one);
      await searches[0]!.end(readFinding(one.after));
      await searches[1]!.end(finding);
      expect(lost(told)).toEqual(['open', undefined]);
    }
  });

  test('is not certain either if another piece falls then', async () => {
    // One pawn attacks the bishop, another one the square that the knight goes to.
    const puzzle = {
      ...example('y1WjB').puzzle,
      fen: '6k1/5ppp/3p4/p7/8/1B1N4/5PPP/6K1 b - - 0 1',
      moves: 'a5a4 b3c2',
    };
    const one = { ...example('y1WjB'), puzzle, ply: 1, wrong: 'd3e5' };
    const knight = readFinding({ cp: 300, moves: 'd6e5 b3c4 h7h6 h2h3 g8h7 g1h2' });
    const bishop = readFinding({ cp: 300, moves: 'a4b3 e5c4 h7h6 h2h3 g8h7 g1h2' });
    const lostAfter = async (first: Finding, second: Finding) => {
      const { searches, told } = ask(one);
      await searches[0]!.end(first);
      await searches[1]!.end(second);
      return lost(told)[1];
    };
    expect(await lostAfter(knight, knight)).toMatchObject({ pieces: ['knight'] });
    expect(await lostAfter(bishop, bishop)).toMatchObject({ pieces: ['bishop'] });
    expect(await lostAfter(knight, bishop)).toBeUndefined();
  });

  test('needs no second look at a mate that was a threat before', async () => {
    const one = example('YWNb6');
    const { searches, told } = ask(one);
    await searches[0]!.end(readFinding(one.after));
    expect(told).toMatchObject([{ cost: 'mate', lost: { says: 'mateThreatened' } }]);
    expect(searches).toHaveLength(1);
  });

  test('is decided together with what the player has missed', async () => {
    const both = example('R3h6v');
    const { searches, told } = askWhy(both);
    await searches[0]!.end(readFinding(both.after));
    expect(told).toMatchObject([{ isSure: undefined, lost: 'open' }]);
    await searches[1]!.end(readFinding(both.deeper));
    expect(told[1]).toMatchObject({ isSure: true, lost: { says: 'threatened' } });
    expect(searches).toHaveLength(2);

    // What was clear after the first look stays, even if the engine breaks down after that.
    const mate = example('kY9Zq');
    const later = askWhy(mate);
    await later.searches[0]!.end(readFinding(mate.after));
    expect(later.told).toMatchObject([{ isSure: true, lost: 'open' }]);
    await later.searches[1]!.end();
    expect(later.told[1]).toEqual({ ...later.told[0], lost: undefined });
  });
});

test('if the engine does not work, it says at once that there is nothing to wait for', async () => {
  const { searches, told } = ask(example('KJT33'));
  await searches[0]!.end();
  expect(told).toEqual([undefined]);
  expect(searches).toHaveLength(1);

  const later = ask(example('KJT33'));
  await later.searches[0]!.end(readFinding(example('KJT33').after));
  await later.searches[1]!.end();
  expect(later.told).toHaveLength(2);
  expect(later.told[1]).toBeUndefined();
});

test('once nobody wants to know any more, it stops the engine and says nothing', async () => {
  const { after } = example('KJT33');
  for (const finding of [readFinding(after), undefined]) {
    const { searches, told, abort } = ask(example('KJT33'));
    abort();
    expect(searches[0]!.signal!.aborted).toBe(true);
    await searches[0]!.end(finding);
    expect(told).toEqual([]);
    expect(searches).toHaveLength(1);
  }

  const { searches, told, abort } = ask(example('KJT33'));
  await searches[0]!.end(readFinding(after));
  abort();
  expect(searches[1]!.signal!.aborted).toBe(true);
  await searches[1]!.end();
  expect(told).toHaveLength(1);
});

test('how long a search takes says nothing if it has to wait until the engine is loaded', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  onTestFinished(() => void vi.useRealTimers());
  vi.resetModules();
  const fresh = await import('./ask');
  const takesTooLong = async (hasToLoad: boolean) => {
    const engine = new Searches(hasToLoad);
    const { searches, abort } = ask(example('KJT33'), undefined, engine, fresh.askAbout);
    vi.advanceTimersByTime(PATIENCE + 1);
    abort();
    await searches[0]!.end();
  };
  await takesTooLong(true);
  expect(fresh.isWorthTheWait()).toBe(true);
  await takesTooLong(true);
  expect(fresh.isWorthTheWait(), 'it was unloaded in between').toBe(true);
  await takesTooLong(false);
  expect(fresh.isWorthTheWait()).toBe(false);
});

test('waiting for the engine makes sense as long as it was in time the last time', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  onTestFinished(() => void vi.useRealTimers());
  const finding = readFinding(example('KJT33').after);
  const answersAfter = async (time: number, finding?: Finding) => {
    const { searches } = ask(example('KJT33'));
    vi.advanceTimersByTime(time);
    await searches[0]!.end(finding);
    // How long the second search takes says nothing about the first.
    vi.advanceTimersByTime(PATIENCE);
    await searches[1]?.end(finding);
  };
  const goesOnAfter = async (time: number) => {
    const { searches, abort } = ask(example('KJT33'));
    vi.advanceTimersByTime(time);
    abort();
    await searches[0]!.end();
  };
  expect(isWorthTheWait(), 'nobody has waited in vain so far').toBe(true);
  await answersAfter(PATIENCE - 1, finding);
  expect(isWorthTheWait()).toBe(true);

  await answersAfter(PATIENCE + 1, finding);
  expect(isWorthTheWait(), 'it comes too late').toBe(false);
  await goesOnAfter(10);
  expect(isWorthTheWait(), 'nobody knows if it would have been in time').toBe(false);
  await answersAfter(PATIENCE - 1, finding);
  expect(isWorthTheWait(), 'it is fast again').toBe(true);

  await goesOnAfter(10);
  expect(isWorthTheWait()).toBe(true);
  await goesOnAfter(PATIENCE + 1);
  expect(isWorthTheWait(), 'it had time enough').toBe(false);
  await answersAfter(10);
  expect(isWorthTheWait(), 'it fails at once').toBe(true);
});
