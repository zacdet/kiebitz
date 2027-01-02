import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { filesThatKnowNarrow, NARROW_ON_THE_WEBSITE } from './build';

test('the build for the Mac knows every file that asks whether the window is narrow', () => {
  const src = join(import.meta.dirname, '../src');
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(css|svelte|ts)$/.test(file))
    .filter((file) => readFileSync(join(src, file), 'utf8').includes(NARROW_ON_THE_WEBSITE))
    .map((file) => `src/${file}`);
  expect(files.sort()).toEqual([...filesThatKnowNarrow].sort());
});
