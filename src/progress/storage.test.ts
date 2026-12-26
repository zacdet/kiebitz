import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { BrowserStorage } from './browser-storage';
import type { Result } from './result';
import { checks } from './storage.checks';

for (const [name, check] of Object.entries(checks)) {
  test(`in the browser, ${name}`, () =>
    check((device) => new BrowserStorage(`${name}, ${device}`)));
}

test('there is something to check', () => {
  expect(Object.keys(checks)).not.toEqual([]);
});

test('the browser keeps all results or, if one of them cannot be kept, none', async () => {
  const storage = new BrowserStorage('all or none');
  const cannotBeKept = { id: 'b', puzzle: () => {} } as unknown as Result;
  await expect(storage.add([{ id: 'a' } as Result, cannotBeKept])).rejects.toThrow();
  expect(await storage.read()).toEqual([]);
});
