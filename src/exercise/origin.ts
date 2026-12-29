import type { PastBlunder } from '../game/blunders';
import type texts from '../i18n/en/exercise';
import type { Language } from '../i18n/language.svelte';
import { ago } from '../practice/ago';

/** Which game a blunder comes from. */
export const origin = (
  { opponent, time }: Pick<PastBlunder, 'opponent' | 'time'>,
  now: Date,
  t: typeof texts,
  language: Language,
): string =>
  t.fromGame.replace('{n}', `${opponent.number}`).replace('{ago}', ago(time, now, language));
