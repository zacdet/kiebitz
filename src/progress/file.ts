import { flawOfEntry, type KeptEntry } from '../game/entry';
import { flawOfVersion, isRecord, type Flaw } from './flaw';
import { byTimer, Rests, type Rest } from './rests';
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

/** The end of the first line in a file with games, and the last line. The entries are in between. */
const [beforeEntries, afterEntries] = ['"entries":[', ']}'];

/**
 * Puts results and the entries of games into a file, whichever version of the app they come from. It
 * is JSON, but every entry has a line of its own: there may be many megabytes of them, and like this
 * nobody has to take them in at once.
 */
export function toFile(results: readonly unknown[], entries: readonly unknown[] = []): string {
  const app = 'freibauer';
  if (entries.length === 0) return JSON.stringify({ app, version: withoutGames, results });
  const rest = JSON.stringify({ app, version: withGames, results });
  return `${rest.slice(0, -1)},${beforeEntries}\n${linesWith(entries)}\n${afterEntries}`;
}

const linesWith = (entries: readonly unknown[]) =>
  entries.map((entry) => JSON.stringify(entry)).join(',\n');

/** The same file piece by piece, for entries of which only a few come at a time. */
export async function* inPieces(
  results: readonly unknown[],
  entries: AsyncIterable<readonly unknown[]>,
): AsyncGenerator<string> {
  const end = `\n${afterEntries}`;
  let isEmpty = true;
  for await (const some of entries) {
    if (some.length === 0) continue;
    yield isEmpty ? toFile(results, some).slice(0, -end.length) : `,\n${linesWith(some)}`;
    isEmpty = false;
  }
  yield isEmpty ? toFile(results) : end;
}

/** What is in a file with progress. */
export interface Content {
  results: Result[];
  /** Some of the entries at a time, and all of them again whenever somebody asks. */
  entries: AsyncIterable<KeptEntry[]>;
}

/**
 * What is in a file: all of it or, if there is anything wrong with it, nothing. Among the entries,
 * there may be some that only a newer version of the app can read. `rest` says how the page rests
 * while it goes through a large one.
 */
export async function fromFile(
  file: Blob,
  rest: Rest = byTimer,
): Promise<Content | { failed: Flaw }> {
  const first = await firstLineOf(file, rest);
  if (first.endsWith(beforeEntries)) {
    const content = await contentOf(`${first}${afterEntries}`, () => entriesIn(file, rest));
    if (!('failed' in content) || content.failed !== 'broken') return content;
  }
  // Another program may have written it once more, with line breaks wherever it likes.
  return contentOf(await file.text());
}

/** The same for a text, of which the entries may be somewhere else. */
async function contentOf(
  text: string,
  entriesElsewhere?: () => AsyncIterable<any[]>,
): Promise<Content | { failed: Flaw }> {
  try {
    const content: unknown = JSON.parse(text);
    if (!isRecord(content) || content.app !== 'freibauer') return { failed: 'broken' };
    const failed = flawOfVersion(content.version, withGames);
    if (failed) return { failed };
    const { results } = content;
    const all = content.version === withoutGames ? [] : content.entries;
    if (!Array.isArray(results) || !Array.isArray(all)) return { failed: 'broken' };
    for (const result of results) {
      const failed = flawOf(result);
      if (failed) return { failed };
    }
    const entries = {
      async *[Symbol.asyncIterator]() {
        if (entriesElsewhere && content.version !== withoutGames) yield* entriesElsewhere();
        else for (let i = 0; i < all.length; i += 1000) yield all.slice(i, i + 1000);
      },
    };
    for await (const some of entries) {
      if (some.some((entry) => flawOfEntry(entry) === 'broken')) return { failed: 'broken' };
    }
    return { results, entries };
  } catch {
    // It is not JSON.
    return { failed: 'broken' };
  }
}

async function firstLineOf(file: Blob, rest: Rest): Promise<string> {
  for await (const [first] of linesOf(file, rest)) if (first !== undefined) return first;
  return '';
}

/** The entries in a file that the app has written. */
async function* entriesIn(file: Blob, rest: Rest): AsyncGenerator<any[]> {
  let isFirst = true;
  // Every entry but the last has a comma after it.
  let hasMore = true;
  let isOver = false;
  for await (const lines of linesOf(file, rest)) {
    const entries: unknown[] = [];
    for (const line of lines) {
      if (isFirst) {
        isFirst = false;
      } else if (hasMore) {
        hasMore = line.endsWith(',');
        entries.push(JSON.parse(hasMore ? line.slice(0, -1) : line));
      } else if (line === afterEntries && !isOver) {
        isOver = true;
      } else {
        throw new Error('There is more than there should be');
      }
    }
    yield entries;
  }
  if (!isOver) throw new Error('The end is missing');
}

/** The lines of a file, some at a time. It never has more than a small piece of it in memory. */
export async function* linesOf(
  file: Blob,
  rest: Rest,
  encoding?: string,
): AsyncGenerator<string[]> {
  const piece = 1 << 18;
  const rests = new Rests(rest);
  const decoder = new TextDecoder(encoding);
  let begun = '';
  for (let from = 0; from < file.size; from += piece) {
    const bytes = await file.slice(from, from + piece).arrayBuffer();
    const lines = decoder.decode(bytes, { stream: true }).split('\n');
    lines[0] = begun + lines[0]!;
    // This one may go on in the next piece.
    begun = lines.pop()!;
    yield lines;
    await rests.after(bytes.byteLength);
  }
  yield [begun];
}
