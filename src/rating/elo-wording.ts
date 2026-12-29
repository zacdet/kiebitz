import { strengths } from '../game/strength';
import type { Summary } from '../game/summary';
import type texts from '../i18n/en/elo';
import { LATEST, whyNotCounted, type Elo } from './elo';
import { range } from './rating';

/** How the app puts an Elo. */
export interface EloWording {
  number: string;
  /** Between which numbers it probably is, how many games it comes from, and what it is not. */
  about: string;
}

/** Nobody knows an Elo to the last digit, and it would look as if the app did. */
const rounded = (elo: number) => Math.round(elo / 10) * 10;

/**
 * The lowest number that the app names. The easiest opponent is even weaker, but a number near zero
 * or below it says nothing to anybody.
 */
const LOWEST = 100;

/** Above the strongest opponent, nothing is measured. */
const HIGHEST = rounded(strengths.at(-1)!.elo);

/** Puts an Elo into words, once there is a game that counts. */
export function describeElo({ elo, error, count }: Elo, t: typeof texts): EloWording {
  const [number, from, to] = [0, -1, 1].map((side) => rounded(elo + side * range({ error })));
  return {
    number: numberFor(number!, t),
    about: `${[rangeFor(from!, to!, t), gamesFor(count, t)].filter(Boolean).join(', ')}. ${t.only}`,
  };
}

function numberFor(elo: number, t: typeof texts): string {
  if (elo < LOWEST) return t.below.replace('{n}', `${LOWEST}`);
  if (elo > HIGHEST) return t.above.replace('{n}', `${HIGHEST}`);
  return `${elo}`;
}

/** Only with those of its ends that the app names. Without either, the number says it all. */
function rangeFor(from: number, to: number, t: typeof texts): string {
  const isNamed = (elo: number) => elo >= LOWEST && elo <= HIGHEST;
  let words = isNamed(to) ? t.atMost : '';
  if (isNamed(from)) words = isNamed(to) ? t.between : t.atLeast;
  return words.replace('{from}', `${from}`).replace('{to}', `${to}`);
}

function gamesFor(count: number, t: typeof texts): string {
  if (count === 1) return t.fromOne;
  return (count < LATEST ? t.fromSome : t.fromLatest).replace('{n}', `${count}`);
}

/** For each of these games, with the latest first: whether it counts for the Elo, and if not, why. */
export const describeCounting = (games: readonly Summary[], t: typeof texts): string[] =>
  whyNotCounted(games).map((why) => t[why ?? 'counts'].replace('{n}', `${LATEST}`));
