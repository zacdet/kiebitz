import { leadFor, type Lead } from '../analysis/wording';
import type { EndForPlayer } from '../game/summary';
import type texts from '../i18n/en/openings';
import type { OwnOpening } from './own-openings';

/** Fewer games than this do not say much. */
const ENOUGH = 5;

/** What a row says about an opening. */
export interface OpeningWording {
  /** What has come of its games, and how the player stood after it if anybody knows */
  small: string;
  /** How many games there are with it */
  aside: string;
}

/** Wherever a number does not say much, a word about it comes right after it. */
export function describeOpening(
  { games, afterwards, ...results }: Omit<OwnOpening, 'family' | 'since'>,
  t: typeof texts,
): OpeningWording {
  const isFew = games.length < ENOUGH;
  const parts = [describeResults(results, t), isFew && t.tooFew];
  if (afterwards) {
    // One word about both of them is enough.
    const isUnsure = !isFew && afterwards.games < ENOUGH;
    parts.push(describeAfterwards(afterwards, t), isUnsure && t.tooFew);
  }
  return {
    small: parts.filter(Boolean).join(' · '),
    aside: games.length === 1 ? t.oneGame : t.games.replace('{n}', `${games.length}`),
  };
}

const ends = ['won', 'drawn', 'lost', 'abandoned'] as const satisfies EndForPlayer[];

/** Leaves out what has never happened. */
const describeResults = (results: Record<EndForPlayer, number>, t: typeof texts): string =>
  ends
    .filter((end) => results[end] > 0)
    .map((end) => t[end].replace('{n}', `${results[end]}`))
    .join(', ');

/** What it means for one side if the other one has this lead. */
const behind = {
  equal: 'equal',
  slightlyBetter: 'slightlyWorse',
  better: 'worse',
  winning: 'losing',
} as const satisfies Record<Lead, keyof typeof texts>;

/** On average, unless it was only one game. */
function describeAfterwards(
  { chances, games }: Required<OwnOpening>['afterwards'],
  t: typeof texts,
): string {
  const stood = chances < 50 ? behind[leadFor(100 - chances)] : leadFor(chances);
  return (games === 1 ? t.afterOne : t.afterSome).replace('{stood}', t[stood]);
}
