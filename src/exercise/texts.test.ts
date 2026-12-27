import { expect, test } from 'vitest';
import { languages } from '../i18n/language.svelte';

/**
 * Everything there is to read while solving puzzles: next to the board and about the round. The
 * name of a piece is always one word. What the demos say is checked in `content/demos/`.
 */
const files = import.meta.glob<Record<string, string>>(
  '../i18n/*/{aftermath,board,demo,exercise,placement,practice,rating,session,why}.ts',
  { eager: true, import: 'default' },
);

test('no text on the pages for puzzles has more than 12 words, in any language', () => {
  expect(Object.keys(files)).toHaveLength(9 * Object.keys(languages).length);
  for (const [file, texts] of Object.entries(files)) {
    for (const text of Object.values(texts)) {
      expect(text.trim().split(/\s+/).length, `${file}: ${text}`).toBeLessThanOrEqual(12);
    }
  }
});
