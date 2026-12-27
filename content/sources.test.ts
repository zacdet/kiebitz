import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { sources } from '../src/sources/sources';
import { packs } from './packs.test-support';

const works = sources
  .flatMap(({ groups }) => groups.flatMap(({ works }) => works))
  .filter((work) => 'name' in work);

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

test('the page of sources names where all puzzles come from, with their licence', () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' });
  expect([...packs.keys()].sort()).toEqual(files.filter((name) => name.endsWith('.json')).sort());
  for (const [path, { source }] of packs) {
    const { name, url, license } = source;
    expect(works, path).toContainEqual(expect.objectContaining({ name, url, license }));
  }
});

test('the page of sources names every package in the app, who made it and its licence', () => {
  const root = join(import.meta.dirname, '../package.json');
  const shipped = Object.keys(readJson(root).dependencies).flatMap((name) => {
    const file = findPackage(name, root);
    // Svelte needs its own packages only for building.
    const brought = name === 'svelte' ? [] : Object.keys(readJson(file).dependencies ?? {});
    return [file, ...brought.map((name) => findPackage(name, file))];
  });
  expect(shipped.map((file) => readJson(file).name)).toContain('@badrap/result');
  for (const file of shipped) {
    const { name, license, author } = readJson(file);
    const work = works.find((work) => work.name === name);
    expect(work, name).toMatchObject({ license, by: expect.any(String) });
    // Some packages name their maker only in the licence.
    const texts = readdirSync(dirname(file)).filter((name) => /^licen[cs]e/i.test(name));
    const makers = [
      author,
      ...texts.map((name) => readFileSync(join(dirname(file), name), 'utf8')),
    ];
    expect(makers.join(), name).toContain(work!.by);
  }
});

/** The package.json of a package, as the file `from` would find it. */
function findPackage(name: string, from: string): string {
  const folders = createRequire(from).resolve.paths(name)!;
  const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
  // pnpm links the packages to where the ones they need lie next to them.
  return realpathSync(file!);
}
