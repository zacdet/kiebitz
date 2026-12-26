import { expect, test } from 'vitest';
import { newId } from './id';

test('ids are so long that no two devices ever make up the same one', () => {
  const ids = Array.from({ length: 1000 }, () => newId());
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{32}$/);
  expect(new Set(ids).size).toBe(ids.length);
});
