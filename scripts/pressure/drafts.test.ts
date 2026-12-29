import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { drawAll } from './drafts';
import found from './found.json';

// Otherwise the pictures would show something else than what the code says by now.
test.each(drawAll(found))('the picture of $name is up to date', ({ name, picture }) => {
  const file = join(import.meta.dirname, `../../docs/images/pressure-${name}.svg`);
  expect(picture, 'Run the command in scripts/pressure.ts').toBe(readFileSync(file, 'utf8'));
});
