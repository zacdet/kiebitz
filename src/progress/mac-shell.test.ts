import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { shellBehind, type Request } from './mac-shell';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('if the Mac app never answers, reading and writing fail after ten seconds', async () => {
  const shell = shellBehind(() => new Promise(() => {}));
  const outcomes: string[] = [];
  shell.read('progress.jsonl', 0).catch(() => outcomes.push('not read'));
  shell.append('progress.jsonl', 'text').catch(() => outcomes.push('not written'));
  await vi.advanceTimersByTimeAsync(9_999);
  expect(outcomes).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(outcomes).toEqual(['not read', 'not written']);
});

test('the app gets to know at once what there is of the page', () => {
  const asked: Request[] = [];
  const shell = shellBehind(async (request) => void asked.push(request));
  const bar = { width: 800, height: 52, buttons: [] };
  shell.describe({ name: 'Profile', tab: 'profile', commands: ['start'], bar });
  expect(asked).toEqual([
    { do: 'describe', name: 'Profile', tab: 'profile', commands: ['start'], bar },
  ]);
});

test('the player may leave the dialog open for as long as they like', async () => {
  const shell = shellBehind(() => new Promise((resolve) => setTimeout(resolve, 3_600_000)));
  let isSaved = false;
  void shell.save('freibauer.json', file('{}')).then(() => (isSaved = true));
  await vi.advanceTimersByTimeAsync(3_599_999);
  expect(isSaved).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(isSaved).toBe(true);
});

test('the app fetches a file piece by piece, but not before the player has a place for it', async () => {
  const mac = new Mac();
  const begun: string[] = [];
  async function* content() {
    for (const piece of ['one', 'two']) {
      begun.push(piece);
      yield piece;
    }
  }
  mac.place = new Promise((resolve) => setTimeout(resolve, 1000, true));
  const saving = mac.shell.save('freibauer.json', content());
  await vi.advanceTimersByTimeAsync(999);
  expect(begun).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  await saving;
  expect(mac.files).toEqual([['freibauer.json', 'one', 'two']]);
});

test('whoever saves again meanwhile gets two whole files', async () => {
  const mac = new Mac();
  await Promise.all([
    mac.shell.save('first.json', file('1', '2', '3')),
    mac.shell.save('second.json', file('a', 'b')),
  ]);
  expect(mac.files).toEqual([
    ['first.json', '1', '2', '3'],
    ['second.json', 'a', 'b'],
  ]);
});

test('if a file cannot be saved, the next one can', async () => {
  const mac = new Mac();
  async function* broken() {
    yield 'one';
    throw new Error('The storage is blocked');
  }
  await expect(mac.shell.save('first.json', broken())).rejects.toThrow('blocked');
  await mac.shell.save('second.json', file('a'));
  expect(mac.files).toEqual([['second.json', 'a']]);
});

test('once there is an answer, nothing waits any more', async () => {
  const shell = shellBehind(async () => 'answer');
  expect(await shell.read('progress.jsonl', 0)).toBe('answer');
  expect(vi.getTimerCount()).toBe(0);
});

async function* file(...pieces: string[]): AsyncGenerator<string> {
  yield* pieces;
}

/** Stands in for the Mac app. It takes files the way mac/Freibauer/App.swift does. */
class Mac {
  /** The files that are complete: their names, and the pieces in them. */
  readonly files: string[][] = [];
  /** Whether the player picks a place for the file, once they have decided. */
  place = Promise.resolve(true);
  readonly shell = shellBehind(async (request: Request) => {
    if (request.do !== 'save' || !(await this.place)) return;
    const pieces: string[] = [];
    for (let piece; (piece = await window.nextPieceOfFile!()) !== undefined;) pieces.push(piece);
    this.files.push([request.name, ...pieces]);
  });
}
