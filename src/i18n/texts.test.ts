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
