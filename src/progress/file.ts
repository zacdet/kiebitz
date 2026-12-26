import { flawOf, flawOfVersion, isRecord, type Flaw, type Result } from './result';

/** What a file with progress is called that was saved on this day. */
export function nameOfDay(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return `freibauer-${day.map((part) => String(part).padStart(2, '0')).join('-')}.json`;
}

export function write(results: readonly unknown[]): string {
  return JSON.stringify({ app: 'freibauer', version: 1, results });
}

/** Reads a file with progress. It counts as a whole or, if anything is wrong with it, not at all. */
export function parse(content: string): { results: Result[] } | { failed: Flaw } {
  let file: unknown;
  try {
    file = JSON.parse(content);
  } catch {
    return { failed: 'broken' };
  }
  if (!isRecord(file) || file.app !== 'freibauer') return { failed: 'broken' };
  const failed = flawOfVersion(file.version);
  if (failed) return { failed };
  if (!Array.isArray(file.results)) return { failed: 'broken' };
  for (const result of file.results) {
    const failed = flawOf(result);
    if (failed) return { failed };
  }
  return { results: file.results };
}
