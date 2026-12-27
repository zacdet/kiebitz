import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { sources } from '../src/sources/sources';
import { packs } from './packs.test-support';

const works = sources.flatMap(({ groups }) => groups.flatMap(({ works }) => works));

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
      author?.name ?? author,
      ...texts.map((name) => readFileSync(join(dirname(file), name), 'utf8')),
    ];
    expect(makers.join(), name).toContain(work!.by!.split(', ')[0]);
  }
});

test('the page of sources names everyone who made the engine, and leads to its source code', () => {
  const folder = dirname(findPackage('stockfish', join(import.meta.dirname, '../package.json')));
  const { version, contributors } = readJson(join(folder, 'package.json'));
  const read = (ending: string) =>
    readFileSync(join(folder, `bin/stockfish-19-lite-single.${ending}`), 'latin1');
  const [header] = read('js').split('*/');
  const engine = works.find(({ name }) => name === 'stockfish')!;
  for (const maker of engine.by!.split(', ').slice(1)) {
    expect(header + contributors[0].name).toContain(maker);
  }
  expect(engine.url).toBe(`https://github.com/nmrugg/stockfish.js/tree/v${version}`);

  const net = works.find(({ name }) => name.startsWith('nn-'))!;
  expect(read('wasm')).toContain(`${net.name}.nnue`);
  expect(header).toContain(net.by);
  expect(header).toContain(net.url);
});

/** The package.json of a package, as the file `from` would find it. */
function findPackage(name: string, from: string): string {
  const folders = createRequire(from).resolve.paths(name)!;
  const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
  // pnpm links the packages to where the ones they need lie next to them.
  return realpathSync(file!);
}
