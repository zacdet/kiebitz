import { flawOfEntry, type KeptEntry } from '../game/entry';
import { flawOfVersion, isRecord, type Flaw } from './flaw';
import { flawOf, type Result } from './result';

/** What a file with progress is called if it is saved on this day. */
export function fileName(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return `freibauer-${day.map((part) => String(part).padStart(2, '0')).join('-')}.json`;
}

/**
 * The first version of files has no games. As long as there are none, a file still has that version,
 * so that every app can read it.
 */
const withoutGames = 1;
const withGames = 2;

/** Puts results and the entries of games into a file, whichever version of the app they come from. */
export function toFile(results: readonly unknown[], entries: readonly unknown[] = []): string {
  const app = 'freibauer';
  if (entries.length === 0) return JSON.stringify({ app, version: withoutGames, results });
  return JSON.stringify({ app, version: withGames, results, entries });
}

/** The same file piece by piece, for entries of which only a few come at a time. */
export async function* inPieces(
  results: readonly unknown[],
  entries: AsyncIterable<readonly unknown[]>,
): AsyncGenerator<string> {
  let isEmpty = true;
  for await (const some of entries) {
    if (some.length === 0) continue;
    // Its end is missing, because more may come.
    yield isEmpty ? toFile(results, some).slice(0, -2) : `,${JSON.stringify(some).slice(1, -1)}`;
    isEmpty = false;
  }
  yield isEmpty ? toFile(results) : ']}';
}

/**
 * What is in a file: all of it or, if there is anything wrong with it, nothing. Among the entries,
 * there may be some that only a newer version of the app can read.
 */
export function fromFile(
  content: string,
): { results: Result[]; entries: KeptEntry[] } | { failed: Flaw } {
  let file: unknown;
  try {
    file = JSON.parse(content);
  } catch {
    return { failed: 'broken' };
  }
  if (!isRecord(file) || file.app !== 'freibauer') return { failed: 'broken' };
  const failed = flawOfVersion(file.version, withGames);
  if (failed) return { failed };
  const { results } = file;
  const entries = file.version === withoutGames ? [] : file.entries;
  if (!Array.isArray(results) || !Array.isArray(entries)) return { failed: 'broken' };
  for (const result of results) {
    const failed = flawOf(result);
    if (failed) return { failed };
  }
  if (entries.some((entry) => flawOfEntry(entry) === 'broken')) return { failed: 'broken' };
  return { results, entries };
}
