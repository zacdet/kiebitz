import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { Pack } from '../src/exercise/puzzle';
import { sources } from '../src/sources/sources';

const works = sources.flatMap(({ groups }) => groups.flatMap(({ works }) => works));

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

test('the page of sources names where all puzzles come from, with their licence', () => {
  const packs = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(
    (name) => name.endsWith('.json'),
  );
  expect(packs).toEqual(expect.arrayContaining(['puzzles/lichess.json', 'strategy/strategy.json']));
  for (const pack of packs) {
    const { name, url, license } = (readJson(join(import.meta.dirname, pack)) as Pack).source;
    expect(works, pack).toContainEqual(expect.objectContaining({ name, url, license }));
  }
});

test('the page of sources names every package in the app, with its licence', () => {
  const root = join(import.meta.dirname, '../package.json');
  const shipped = Object.keys(readJson(root).dependencies).flatMap((name) => {
    const file = findPackage(name, root);
    const { license, dependencies = {} } = readJson(file);
    // Svelte needs its own packages only for building.
    const brought = name === 'svelte' ? [] : Object.keys(dependencies);
    return [
      { name, license },
      ...brought.map((name) => ({ name, license: readJson(findPackage(name, file)).license })),
    ];
  });
  expect(shipped).toContainEqual({ name: 'chessops', license: 'GPL-3.0-or-later' });
  for (const { name, license } of shipped) {
    expect(works, name).toContainEqual(expect.objectContaining({ name, license }));
  }
});

/** The package.json of a package, as the file `from` would find it. */
function findPackage(name: string, from: string): string {
  const folders = createRequire(from).resolve.paths(name)!;
  const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
  // pnpm links the packages to where the ones they need lie next to them.
  return realpathSync(file!);
}
