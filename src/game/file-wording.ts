import { describeDate } from '../i18n/date';
import type gameTexts from '../i18n/en/game';
import type texts from '../i18n/en/read-in';
import type { Language } from '../i18n/language.svelte';
import type { FileFlaw, FileGame } from './pgn';
import type { RowLine } from './wording';

/** What there is to see of a game before somebody opens it. Its moves take up more room than that. */
export type Listed = Pick<FileGame, 'source' | 'result' | 'failed'>;

/**
 * What the row of a game in a file says: who has played it, how it has ended, when it was, and why
 * nobody can look at it if something is wrong with it.
 */
export function linesFor(
  { source, result, failed }: Listed,
  t: { file: typeof texts; game: typeof gameTexts },
  language: Language,
): RowLine[] {
  const { white = t.game.white, black = t.game.black, date } = source;
  return [
    [`${white} – ${black}`, result === '*' ? t.game.isAbandoned : written(result)],
    ...(date ? [[describeDate(date, language)] satisfies RowLine] : []),
    ...(failed ? [[describeFlaw(failed, t.file)] satisfies RowLine] : []),
  ];
}

/** The way it stands in books, with a dash. */
const written = (result: string) => result.replaceAll('1/2', '½').replace('-', '–');

const describeFlaw = (failed: FileFlaw, t: typeof texts): string =>
  failed.kind === 'move' ? t.move.replace('{n}', `${failed.number}`) : t[failed.kind];
