import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { file as engineFile } from '../scripts/engine-file';
import { iconSets, signFonts, symbolFonts } from '../scripts/recogniser/material';
import { pieceSets } from '../scripts/screenshots/piece-sets';
import { sources } from '../src/sources/sources';
import { packs } from './packs.test-support';

const groups = sources.flatMap(({ groups }) => groups);
const works = groups.flatMap(({ works }) => works).filter((work) => 'name' in work);

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

test('the page of sources names where all puzzles and names come from, with their licence', () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' });
  const openings = 'openings/openings.json';
  const known = [...packs.keys(), openings].sort();
  expect(known).toEqual(files.filter((name) => name.endsWith('.json')).sort());
  const { sources } = readJson(join(import.meta.dirname, openings));
  // The English names and those in other languages
  expect(sources).toHaveLength(2);
  for (const { name, url, license } of [...packs.values()]
    .map(({ source }) => source)
    .concat(sources)) {
    expect(works, name).toContainEqual(expect.objectContaining({ name, url, license }));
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

test('the page of sources names whatever others wrote that is in the code of the app', () => {
  const code = import.meta.glob<string>(['../src/**/*.{ts,svelte}', '!../src/sources/**'], {
    eager: true,
    query: '?raw',
    import: 'default',
  });
  const from = Object.values(code)
    .join()
    .match(/https:\/\/github\.com\/[\w.-]+\/[\w-]+/g)!;
  expect(from).toContain('https://github.com/lichess-org/scalachess');
  // Vite adds some of its own code to every app that it puts together.
  const vite = readJson(findPackage('vite', join(import.meta.dirname, '../package.json')));
  const byVite = works.find(({ name }) => name === 'vite');
  expect(byVite).toMatchObject({ license: vite.license, licenseFile: expect.any(String) });
  // Nobody finds their licence in a package, so its text has to come with the app.
  const described = { by: expect.any(String), license: expect.any(String) };
  for (const url of from) {
    const work = works.find((work) => work.url === url);
    expect(work, url).toMatchObject({ ...described, licenseFile: expect.any(String) });
  }
});

/** The package.json of a package, as the file `from` would find it. */
function findPackage(name: string, from: string): string {
  const folders = createRequire(from).resolve.paths(name)!;
  const file = folders.map((folder) => join(folder, name, 'package.json')).find(existsSync);
  // pnpm links the packages to where the ones they need lie next to them.
  return realpathSync(file!);
}

test('the page of sources names the recogniser, and all that taught it or tests it', () => {
  const about = (topic: string) => groups.find((group) => group.topic === topic)?.works;
  const license = 'GPL-3.0-or-later';
  expect(about('screenshots')).toEqual([{ text: 'trained', license }]);
  expect(about('boards')).toEqual([{ text: 'own', license }]);
  // The pictures show positions out of all puzzles.
  for (const { source } of packs.values()) {
    const { name, url, license } = source;
    expect(about('positions')).toContainEqual(expect.objectContaining({ name, url, license }));
  }

  // Whatever may only be used without earning money would not leave the app free.
  const open = ['CC0-1.0', 'MIT', 'Apache-2.0', 'W3C-19980720', 'OFL-1.1', 'Bitstream-Vera'];
  const named = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'MPL-2.0'];
  const copyleft = ['GPL-2.0-or-later', 'GPL-3.0-or-later', 'AGPL-3.0-or-later'];
  const findFree = (name: string) => {
    const work = works.find((work) => work.name.split(', ').includes(name));
    expect(work, name).toMatchObject({ by: expect.any(String), url: expect.any(String) });
    expect([...open, ...named, ...copyleft], name).toContain(work!.license);
    return work!;
  };
  for (const { name, address } of pieceSets) {
    // Where the page leads to one commit, it is the one that the pieces come from.
    const [, commit] = findFree(name).url!.match(/\/tree\/(\w{40})\//) ?? [];
    if (commit) expect(address('wK'), name).toContain(`/${commit}/`);
  }
  const packageOf = (path: string) => path.slice(0, path.indexOf('@', 1));
  for (const { icon } of iconSets) findFree(packageOf(icon('king')));
  for (const { file } of symbolFonts) findFree(packageOf(file));
  // There are many of these, and one entry names them all.
  const fonts = findFree('Fontsource').by!.toLowerCase().replaceAll(' ', '-').split(',-');
  expect(signFonts.map((path) => fonts.includes(packageOf(path).split('/')[1]!))).not.toContain(
    false,
  );
});
