import { leadFor, type Lead } from '../analysis/wording';
import type { EndForPlayer } from '../game/summary';
import type { RowLine } from '../game/wording';
import type texts from '../i18n/en/openings';
import type { OwnOpening } from './own-openings';

/** Fewer games than this do not say much. */
const ENOUGH = 5;

/**
 * How many games there are with an opening, what has come of them, and how the player stood after it
 * if anybody knows. Wherever that does not say much, it comes with a word about it.
 */
export function describeOpening(
  title: string,
  { games, afterwards, ...results }: OwnOpening,
  t: typeof texts,
): RowLine[] {
  const count = games.length === 1 ? t.oneGame : t.games.replace('{n}', `${games.length}`);
  const isFew = games.length < ENOUGH;
  const lines: RowLine[] = [[title, count], withDoubt(describeResults(results, t), isFew, t)];
  if (afterwards) {
    // One word about both of them is enough.
    const isUnsure = !isFew && afterwards.games < ENOUGH;
    lines.push(withDoubt(describeAfterwards(afterwards, t), isUnsure, t));
  }
  return lines;
}

const withDoubt = (words: string, isUnsure: boolean, t: typeof texts): RowLine =>
  isUnsure ? [words, t.tooFew] : [words];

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
