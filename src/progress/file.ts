import { flawOf, flawOfVersion, formatVersion, isRecord, type Flaw, type Result } from './result';

/** What a file with progress is called if it is saved on this day. */
export function fileName(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return `freibauer-${day.map((part) => String(part).padStart(2, '0')).join('-')}.json`;
}

export function toFile(results: readonly unknown[]): string {
  return JSON.stringify({ app: 'freibauer', version: formatVersion, results });
}

/** The results in a file: all of them or, if there is anything wrong with it, none. */
export function fromFile(content: string): { results: Result[] } | { failed: Flaw } {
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
