import { expect, test } from 'vitest';
import { languages } from '../i18n/language.svelte';

/** Everything there is to read on the page for puzzles. The name of a piece is always one word. */
const files = import.meta.glob<Record<string, string>>('../i18n/*/{board,exercise,why}.ts', {
  eager: true,
  import: 'default',
});

test('no text on the page for puzzles has more than 12 words, in any language', () => {
  expect(Object.keys(files)).toHaveLength(3 * Object.keys(languages).length);
  for (const [file, texts] of Object.entries(files)) {
    for (const text of Object.values(texts)) {
      expect(text.trim().split(/\s+/).length, `${file}: ${text}`).toBeLessThanOrEqual(12);
    }
  }
});
