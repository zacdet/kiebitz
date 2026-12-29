import { measuredAreas } from '../exercise/puzzle';
import type { Area } from '../progress/result';
import type { Estimate, Known, Profile } from '../rating/rating';

/** How the profile shows an area. */
export interface Bar {
  /**
   * How many of its five boxes are filled. Three are the average of the player, and every one more
   * or less stands for 100 points. Without results, there are none.
   */
  boxes: number;
  /** What there is to say about it. Nothing at first, and never about strategy. */
  word?: Word;
}

/**
 * What can be said about an area compared with the two others: a tendency, which may still turn out
 * to be wrong, or a verdict, once chance is an unlikely explanation.
 */
export type Word = 'probablyWeaker' | 'weakness' | 'probablyStronger' | 'strength';

/** Whether an area is weaker, as far as there is a word for it. */
export const isWeaker = (word: Word | undefined): word is 'probablyWeaker' | 'weakness' =>
  word === 'probablyWeaker' || word === 'weakness';

/**
 * How far the areas of one player usually lie apart, as a standard deviation. Our estimate is 45 to
 * 95 points, and most likely 65. It comes from the 256 players whose results are complete in the
 * first part of the Amsterdam Chess Test, https://cran.r-universe.dev/LNIRT/data/AmsterdamChess/csv.
 * For choosing puzzles, `rating.ts` allows for more.
 */
const SPREAD = 65;

/** From how many results in each area on they are compared. */
const ENOUGH = 20;

/** An area that can be compared, because its puzzles are rated on the same scale as the others. */
export type Compared = (typeof measuredAreas)[number];

export const isCompared = (area: Area | undefined): area is Compared =>
  measuredAreas.some((measured) => measured === area);

/** Puzzles say nothing about the opening, so there is nothing to show about it. */
export function barsOf(profile: Profile): Record<Exclude<Area, 'opening'>, Bar> {
  const compared = measuredAreas.map((area) => profile[area]).filter(({ count }) => count > 0);
  // Where nothing else is known, strategy is all there is, and so it is the average.
  if (compared.length === 0) compared.push(profile.strategy);
  const average = compared.reduce((sum, { rating }) => sum + rating, 0) / compared.length;
  const bar = (area: Compared): Bar => ({
    boxes: boxes(profile[area], average),
    word: wordFor(area, profile),
  });
  return {
    tactics: bar('tactics'),
    calculation: bar('calculation'),
    endgame: bar('endgame'),
    strategy: { boxes: boxes(profile.strategy, average) },
  };
}

/** The less is known about an area, the closer it stays to the average. */
function boxes({ rating, error, count }: Estimate, average: number): number {
  if (count === 0) return 0;
  const weight = SPREAD ** 2 / (SPREAD ** 2 + error ** 2);
  return Math.max(1, Math.min(5, 3 + Math.round((weight * (rating - average)) / 100)));
}

/**
 * The areas from the one that looks weakest on. Before there is anything to see, they stay as they
 * are.
 */
export const fromWeakest = (profile: Profile): Compared[] =>
  measuredAreas.toSorted((a, b) => behind(b, profile) - behind(a, profile));

/** The limits are set so that chance alone rarely leads to a verdict. The tests on words say how. */
function wordFor(area: Compared, profile: Profile): Word | undefined {
  if (measuredAreas.some((area) => profile[area].count < ENOUGH)) return undefined;
  if (behind(area, profile) > 3) return 'weakness';
  if (behind(area, profile) > 2) return 'probablyWeaker';
  if (ahead(area, profile) > 2.3) return 'strength';
  if (ahead(area, profile) > 1.5) return 'probablyStronger';
  return undefined;
}

/** How far an area is behind the average of the two others, in standard errors of the difference. */
function behind(area: Compared, profile: Profile): number {
  const [better, worse] = others(area, profile);
  // An average is known better than each of its two parts.
  const error = Math.hypot(better.error, worse.error) / 2;
  return -lead(profile[area], { rating: (better.rating + worse.rating) / 2, error });
}

/**
 * How far it is ahead of the better one. If one area is weak, both others are ahead of the average,
 * but that alone is no strength.
 */
const ahead = (area: Compared, profile: Profile) => lead(profile[area], others(area, profile)[0]);

/** What is known about the two other areas, the better one first. */
function others(area: Compared, profile: Profile): [Known, Known] {
  const [better, worse] = measuredAreas
    .filter((other) => other !== area)
    .map((other) => profile[other])
    .sort((a, b) => b.rating - a.rating);
  return [better!, worse!];
}

const lead = (a: Known, b: Known) => (a.rating - b.rating) / Math.hypot(a.error, b.error);
