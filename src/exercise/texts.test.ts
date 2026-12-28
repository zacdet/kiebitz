import { expect, test } from 'vitest';

/**
 * Everything there is to read. New files are in here by themselves, and one that needs longer texts
 * is left out in a line of its own. The name of a piece is always one word. What the demos say is
 * checked in `content/demos/`.
 */
const files = import.meta.glob<Record<string, string>>(
  [
    '../i18n/*/*.ts',
    // Says where progress is kept and how it could get lost.
    '!../i18n/*/progress.ts',
  ],
  { eager: true, import: 'default' },
);

test('no text has more than 12 words, in any language', () => {
  expect(Object.keys(files)).not.toEqual([]);
  for (const [file, texts] of Object.entries(files)) {
    for (const text of Object.values(texts)) {
      expect(text.trim().split(/\s+/).length, `${file}: ${text}`).toBeLessThanOrEqual(12);
    }
  }
});
