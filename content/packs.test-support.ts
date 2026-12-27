/// <reference types="vite/client" />
// For tests: all puzzles, as the app gets them.
import { readPack, type Pack } from '../src/exercise/puzzle';

const files = import.meta.glob<string>(['./puzzles/*.json', './strategy/*.json'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The packs by the paths of their files, like "strategy/strategy.json". */
export const packs = new Map(
  Object.entries(files).map(([path, text]): [string, Pack] => [
    path.slice('./'.length),
    JSON.parse(text),
  ]),
);

/** The puzzles of all packs. */
export const puzzles = [...packs.values()].flatMap(readPack);
