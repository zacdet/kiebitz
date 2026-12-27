import { expect, test } from 'vitest';
import { language } from '../i18n/language.svelte';
import { textOf } from './text';

/** A rating whose range reaches this far to either side. */
const known = (rating: number, range: number) => ({ rating, error: range / 1.96, count: 20 });

test.each([
  ['nothing', { rating: 1500, error: 500, count: 0 }, '–'],
  ['a rating', known(1471.6, 68.4), '1472 ± 68'],
  ['the lowest number there is', known(399.5, 160), '400 ± 160'],
  ['a little less', known(399.4, 160), 'below 400'],
  ['that not even the easiest puzzle was solved', known(-36, 327), 'below 400'],
])('if this is known: %s', (_, estimate, text) => {
  language.current = 'en';
  expect(textOf(estimate)).toBe(text);
});

test('it speaks the language of the app', () => {
  language.current = 'de';
  expect(textOf(known(-36, 327))).toBe('unter 400');
});
