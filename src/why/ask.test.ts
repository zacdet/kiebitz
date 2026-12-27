import { makeFen } from 'chessops/fen';
import { expect, onTestFinished, test, vi } from 'vitest';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { askAbout, isWorthTheWait, PATIENCE } from './ask';
import cases from './cases.json';
import { readFinding, wrongMove, type Case } from './cases.test-support';
import type { Reply } from './reply';

/** Stands in for the engine. The tests say when a search ends, and what it finds. */
class Searches implements Engine {
  readonly all: {
    fen: string;
    nodes: number;
    signal?: AbortSignal;
    end: (finding?: Finding) => Promise<void>;
  }[] = [];

  search: Engine['search'] = (position, nodes, signal) => {
    const { promise, resolve } = Promise.withResolvers<Finding | undefined>();
    const end = async (finding?: Finding) => {
      resolve(finding);
      // Whoever has waited for it has gone on by then.
      await new Promise((done) => setTimeout(done));
    };
    this.all.push({ fen: makeFen(position.toSetup()), nodes, signal, end });
    return promise;
  };
}

const example = (id: string) => (cases as Case[]).find(({ puzzle }) => puzzle.id === id)!;

function ask(example: Case) {
  const engine = new Searches();
  const wrong = wrongMove(example);
  const told: (Reply | undefined)[] = [];
  const controller = new AbortController();
  void askAbout(wrong, engine, controller.signal, (reply) => told.push(reply));
  return { searches: engine.all, wrong, told, abort: () => controller.abort() };
}

test('what leads to mate or costs material is known after one search', async () => {
  for (const id of ['yBlB1', 'b4VD1']) {
    const { searches, wrong, told } = ask(example(id));
    const { reply, cost } = example(id);
    const fen = makeFen(wrong.position.toSetup());
    expect(searches).toMatchObject([{ fen, nodes: NODES }]);
    await searches[0]!.end(readFinding(reply));
    expect(told.map((reply) => reply?.cost)).toEqual([cost]);
    expect(searches).toHaveLength(1);
  }
});

test('otherwise the board can show the reply while the start of the puzzle is looked at', async () => {
  for (const id of ['KJT33', 'dV1HM']) {
    const { searches, wrong, told } = ask(example(id));
    const { reply, start, cost } = example(id);
    await searches[0]!.end(readFinding(reply));
    expect(told).toHaveLength(1);
    expect(told[0]!.cost).toBeUndefined();
    expect(told[0]!.line.forward()).not.toBe(told[0]!.line);

    const fen = makeFen(wrong.first().position.toSetup());
    expect(searches.slice(1)).toMatchObject([{ fen, nodes: NODES }]);
    await searches[1]!.end(readFinding(start));
    expect(told.map((reply) => reply?.cost)).toEqual([undefined, cost]);
    expect(searches).toHaveLength(2);
  }
});

test('if the engine does not work, it says at once that there is nothing to wait for', async () => {
  const { searches, told } = ask(example('KJT33'));
  await searches[0]!.end();
  expect(told).toEqual([undefined]);
  expect(searches).toHaveLength(1);

  const later = ask(example('KJT33'));
  await later.searches[0]!.end(readFinding(example('KJT33').reply));
  await later.searches[1]!.end();
  expect(later.told).toHaveLength(2);
  expect(later.told[1]).toBeUndefined();
});

test('once nobody wants to know any more, it stops the engine and says nothing', async () => {
  const { reply } = example('KJT33');
  for (const finding of [readFinding(reply), undefined]) {
    const { searches, told, abort } = ask(example('KJT33'));
    abort();
    expect(searches[0]!.signal!.aborted).toBe(true);
    await searches[0]!.end(finding);
    expect(told).toEqual([]);
    expect(searches).toHaveLength(1);
  }

  const { searches, told, abort } = ask(example('KJT33'));
  await searches[0]!.end(readFinding(reply));
  abort();
  expect(searches[1]!.signal!.aborted).toBe(true);
  await searches[1]!.end();
  expect(told).toHaveLength(1);
});

test('waiting for the engine makes sense as long as it was in time the last time', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  onTestFinished(() => void vi.useRealTimers());
  const finding = readFinding(example('KJT33').reply);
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
  expect(isWorthTheWait(), 'before anybody has asked').toBe(true);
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
