import { expect, test } from 'vitest';
import { languages } from './language.svelte';

const files = import.meta.glob<Record<string, string>>('./*/*.ts', {
  eager: true,
  import: 'default',
});

/** Everything there is to read in a language, each under a name like "board.ts: flip". */
function textsIn(language: string): { name: string; text: string }[] {
  return Object.entries(files)
    .filter(([path]) => path.startsWith(`./${language}/`))
    .flatMap(([path, texts]) =>
      Object.entries(texts).map(([key, text]) => ({
        name: `${path.split('/').pop()}: ${key}`,
        text,
      })),
    );
}

test('every text exists in every language', () => {
  const names = (language: string) => textsIn(language).map(({ name }) => name);
  expect(names('en')).toContain('board.ts: flip');
  for (const language of Object.keys(languages)) {
    expect(names(language).sort(), language).toEqual(names('en').sort());
  }
});

test('no text is empty', () => {
  for (const language of Object.keys(languages)) {
    const empty = textsIn(language).filter(({ text }) => !text.trim());
    expect(empty, language).toEqual([]);
  }
});

/** Files with longer texts, each in a line of its own. */
const long = [
  // Where progress is kept and how it could get lost.
  'progress.ts',
];

/** The name of a piece is always one word. What the demos say is checked in `content/demos/`. */
test('no text has more than 12 words, except in the files above', () => {
  for (const language of Object.keys(languages)) {
    const short = textsIn(language).filter(({ name }) => !long.includes(name.split(':')[0]!));
    expect(short, language).not.toEqual([]);
    for (const { name, text } of short) {
      expect(text.trim().split(/\s+/).length, `${language}/${name}: ${text}`).toBeLessThanOrEqual(
        12,
      );
    }
  }
});
