// The names of openings, https://github.com/lichess-org/chess-openings, and what they are called in
// other languages, https://huggingface.co/datasets/Lichess/chess-openings-translations
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { keyOf, partsOf } from '../src/openings/openings';
import type { Row } from './parquet';

/** The collection as it was on 20 November 2026, so that everyone who builds the file gets the same. */
export const NAMES = ['a', 'b', 'c', 'd', 'e'].map(
  (volume) =>
    `https://raw.githubusercontent.com/lichess-org/chess-openings/48a8c0e733facfdc9a3723fe882e51ec28014074/${volume}.tsv`,
);

/** The names in other languages, as they were on 12 May 2026. */
export const TRANSLATIONS =
  'https://huggingface.co/datasets/Lichess/chess-openings-translations/resolve/69943270c7d55243fd807c22662e3dacf7803517/data/train-00000-of-00001.parquet';

/** The names in all parts of the collection, by the positions that they belong to. */
export function namedPositions(parts: readonly string[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const row of parts.flatMap((part) => part.trimEnd().split('\n').slice(1))) {
    const [, name, moves, ...others] = row.split('\t');
    if (!name || !moves || others.length > 0)
      throw new Error(`Not a row of the collection: ${row}`);
    const position = Chess.default();
    // Before every move of White stands its number.
    for (const san of moves.split(' ').filter((word) => !word.endsWith('.'))) {
      const move = parseSan(position, san);
      if (!move) throw new Error(`Nobody can play ${san} in: ${row}`);
      position.play(move);
    }
    const key = keyOf(position);
    if (names.has(key)) throw new Error(`${names.get(key)} is also called ${name}`);
    names.set(key, name);
  }
  return names;
}

/**
 * What parts of the names are called in German, by the name up to the end of the part. A German name
 * belongs to whatever has the same one in English, unless the list says where it belongs. Those
 * without a place are unused.
 */
export function germanNames(
  rows: readonly Row[],
  names: Iterable<string>,
  list: Record<string, readonly string[]> = {},
): { german: Record<string, string>; unused: string[] } {
  const parts = new Set([...names].flatMap(partsOf));
  const spelled = Map.groupBy(parts, plain);
  const places = new Map(
    rows
      .filter(({ lang }) => lang === 'de')
      .map(({ label_en, label, title_en, title }) => {
        const same = [label_en, title_en].flatMap((one) => (one && spelled.get(plain(one))) || []);
        return [(title ?? label)!, new Set(same)];
      }),
  );
  for (const [name, listed] of Object.entries(list)) {
    if (!places.has(name)) throw new Error(`Nothing is called ${name}`);
    places.set(name, new Set(listed));
  }

  const german: Record<string, string> = {};
  for (const [name, some] of places) {
    for (const part of some) {
      if (!parts.has(part)) throw new Error(`There is no opening ${part}`);
      if (german[part]) throw new Error(`${part} is both ${german[part]} and ${name}`);
      // Brackets only tell it from others with the same name.
      german[part] = name.replace(/ \(.*\)$/, '');
    }
  }
  return { german, unused: [...places].flatMap(([name, { size }]) => (size ? [] : name)) };
}

/** The same for every way to write a name: “Grunfeld Defence” is the “Grünfeld Defense”. */
const plain = (name: string): string =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replaceAll('defence', 'defense')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ');
