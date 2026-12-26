import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { checks } from './storage.checks';

// In real browsers, e2e/storage.spec.ts runs them.
for (const [name, check] of Object.entries(checks)) {
  test(`the storage for browsers: ${name}`, () =>
    check((device) => new BrowserStorage(`${name}, ${device}`)));
}

test('there is something to check', () => {
  expect(Object.keys(checks)).not.toEqual([]);
});
