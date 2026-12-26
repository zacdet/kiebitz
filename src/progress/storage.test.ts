import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import { BrowserStorage } from './browser-storage';
import type { Result } from './result';
import { checks, firstFile } from './storage.checks';

afterEach(() => vi.restoreAllMocks());

// In real browsers, e2e/storage.spec.ts runs them.
for (const [name, check] of Object.entries(checks)) {
  test(`the storage for browsers: ${name}`, () =>
    check((device) => new BrowserStorage(`${name}, ${device}`)));
}

test('there is something to check', () => {
  expect(Object.keys(checks)).not.toEqual([]);
});

test('the file from the first version has every occasion and every area', () => {
  const { results }: { results: Result[] } = JSON.parse(firstFile);
  expect(new Set(results.map(({ kind }) => kind))).toEqual(
    new Set(['free', 'test', 'mixed', 'exercise']),
  );
  expect(new Set(results.map(({ puzzle }) => puzzle.area))).toEqual(
    new Set(['tactics', 'calculation', 'strategy', 'endgame', 'opening']),
  );
});

test('the database that the first version has left can still be read', async () => {
  const { results } = JSON.parse(firstFile);
  // Like the file, this is never to be changed.
  await new Promise((resolve) => {
    const request = indexedDB.open('first version', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('results', { keyPath: 'id' });
      for (const result of results) store.add(result);
      request.result.createObjectStore('device').add('d1', 'id');
    };
    request.onsuccess = () => resolve(request.result.close());
  });
  const storage = new BrowserStorage('first version');
  expect(await storage.device()).toBe('d1');
  expect(new Set(await storage.read())).toEqual(new Set(results));
});

test('only a result that is there already may be left out, not one that cannot be written', async () => {
  const storage = new BrowserStorage('full');
  const [result] = JSON.parse(firstFile).results;
  await storage.add([result]);
  await storage.add([result]);
  // This time, the browser says that something else went wrong.
  const full = new DOMException('The disk is full', 'UnknownError');
  vi.spyOn(IDBRequest.prototype, 'error', 'get').mockReturnValue(full);
  await expect(storage.add([result])).rejects.toThrow();
});
