import de from '../i18n/de/rating';
import en from '../i18n/en/rating';
import { texts } from '../i18n/language.svelte';
import { isTooLow, LOWEST, range, type Estimate } from './rating';

/**
 * The rating as the player gets to see it: with its range, or a dash if nothing is known. If it is
 * too low for a number, it only says that.
 */
export function textOf(estimate: Estimate): string {
  if (estimate.count === 0) return '–';
  if (isTooLow(estimate)) return `${texts({ de, en }).below} ${LOWEST}`;
  return `${Math.round(estimate.rating)} ± ${Math.round(range(estimate))}`;
}
