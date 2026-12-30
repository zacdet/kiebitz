import { expect, test } from 'vitest';
import { idFrom, newId } from './id';

test('ids are long, and no two are the same', () => {
  const ids = Array.from({ length: 1000 }, () => newId());
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{32}$/);
  expect(new Set(ids).size).toBe(ids.length);
});

test('an id can also follow from a text, and then it is the same on every device', () => {
  // Whoever has read in a game before would get it once more if this ever changed.
  expect(idFrom('e2e4 e7e5')).toBe('efd9f68290db6dbff1b75e38e04ea8ef');
});

test('texts that hardly differ have ids that differ from the start', () => {
  const ids = Array.from({ length: 1000 }, (_, i) => idFrom(`${idFrom('a game')} ${i}`));
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{32}$/);
  expect(new Set(ids.map((id) => id.slice(0, 8))).size).toBe(ids.length);
});
