import type { PastBlunder } from '../game/blunders';
import { describeOpponent } from '../game/wording';
import { ago } from '../i18n/ago';
import { timeOf } from '../i18n/date';
import type exerciseTexts from '../i18n/en/exercise';
import type gameTexts from '../i18n/en/game';
import type { Language } from '../i18n/language.svelte';

/** Which game a blunder comes from: against whom it was, and how long ago. */
export function origin(
  { beginning, time }: Pick<PastBlunder, 'beginning' | 'time'>,
  now: Date,
  t: { exercise: typeof exerciseTexts; game: typeof gameTexts },
  language: Language,
): string {
  const { opponent, source } = beginning;
  if (opponent) {
    const words = t.exercise.fromGame.replace('{n}', `${opponent.number}`);
    return words.replace('{ago}', ago(time, now, language));
  }
  const words = t.exercise.fromGameWith.replace('{name}', () =>
    describeOpponent(beginning, t.game),
  );
  return source.date ? `${words}, ${ago(timeOf(source.date), now, language)}` : words;
}
