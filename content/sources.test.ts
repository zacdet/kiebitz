import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { file as engineFile } from '../scripts/engine-file';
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
      author?.name ?? author,
      ...texts.map((name) => readFileSync(join(dirname(file), name), 'utf8')),
    ];
    expect(makers.join(), name).toContain(work!.by!.split(', ')[0]);
  }
});

test('the page of sources names everyone who made the engine, and leads to its source code', () => {
  const { version, author, contributors } = readJson(
    findPackage('stockfish', join(import.meta.dirname, '../package.json')),
  );
  const [header] = readFileSync(engineFile, 'utf8').split('*/') as [string];
  const [, others] = header.match(/Based on Stockfish \(c\) (.+)\.\n/)!;
  const makers = [author, ...contributors].map(({ name }) => name);
  const engine = works.find(({ name }) => name === 'stockfish')!;
  expect(engine.by).toBe([...makers, others].join(', '));
  expect(engine.url).toBe(`https://github.com/nmrugg/stockfish.js/tree/v${version}`);

  const net = works.find(({ name }) => name.startsWith('nn-'))!;
  const [, maker, address] = header.match(/Nets by (.+)\n \* (.+)/)!;
  expect(net).toMatchObject({ by: maker, url: address, license: 'CC0-1.0' });
  const program = readFileSync(engineFile.replace(/js$/, 'wasm'), 'latin1');
  expect(program).toContain(`${net.name}.nnue`);
});

test('the page of sources names who drew the pieces, with their licence', () => {
  const components = import.meta.glob<string>('../src/**/*.svelte', {
    eager: true,
    query: '?raw',
    import: 'default',
  });
  const styles = Object.values(components)
    .join()
    .match(/@lichess-org\/chessground\/.+\.css/g)!;
  const { resolve } = createRequire(import.meta.url);
  // The others are about the board.
  const pieces = styles.filter((name) =>
    readFileSync(resolve(name), 'utf8').includes('piece.pawn'),
  );
  expect(pieces).not.toEqual([]);
  for (const style of pieces) {
    const work = works.find(({ name }) => style.endsWith(`.${name.toLowerCase()}.css`));
    // They come with the board but have a licence of their own, so its text has to be there as well.
    const described = { by: expect.any(String), license: expect.any(String) };
    expect(work, style).toMatchObject({ ...described, licenseFile: expect.any(String) });
  }
});

/** The package.json of a package, as the file `from` would find it. */
function findPackage(name: string, from: string): string {
  const folders = createRequire(from).resolve.paths(name)!;
  const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
  // pnpm links the packages to where the ones they need lie next to them.
  return realpathSync(file!);
}
