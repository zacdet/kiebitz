import { describeDate } from '../i18n/date';
import type gameTexts from '../i18n/en/game';
import type texts from '../i18n/en/read-in';
import type { Language } from '../i18n/language.svelte';
import type { Listed } from './game-file';
import type { FileFlaw } from './pgn';
import type { RowLine } from './wording';

/**
 * What the row of a game in a file says: who has played it, how it has ended, when it was, and why
 * nobody can look at it, as far as that is known before somebody tries out its moves.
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

/** Why nobody can look at a game. */
export const describeFlaw = (failed: FileFlaw, t: typeof texts): string =>
  failed.kind === 'move' ? t.move.replace('{n}', `${failed.number}`) : t[failed.kind];
