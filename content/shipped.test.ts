import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { packs } from './packs.test-support';

// Results name puzzles by their ids, and what went wrong comes again days later. So a puzzle that
// was in the app once stays there.
test.each(['puzzles', 'strategy'])('no puzzle that was ever in %s is missing', (folder) => {
  const list = readFileSync(join(import.meta.dirname, folder, 'shipped.txt'), 'utf8');
  const shipped = list.trimEnd().split('\n');
  const now = [...packs].flatMap(([path, { puzzles }]) =>
    path.startsWith(`${folder}/`) ? puzzles.map(({ id }) => id) : [],
  );
  const has = new Set(now);
  expect(
    shipped.filter((id) => !has.has(id)),
    'missing',
  ).toEqual([]);
  // Otherwise nobody would notice when one of the new ones goes missing later.
  const known = new Set(shipped);
  expect(
    now.filter((id) => !known.has(id)),
    'not on the list',
  ).toEqual([]);
});
