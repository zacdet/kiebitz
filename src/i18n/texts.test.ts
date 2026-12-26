import { expect, test } from 'vitest';
import { languages } from './language.svelte';

const files = import.meta.glob<Record<string, string>>('./*/*.ts', {
  eager: true,
  import: 'default',
});

/** Everything there is to read in a language, as "board.ts: flip". */
function textsIn(language: string): string[] {
  return Object.entries(files)
    .filter(([path]) => path.startsWith(`./${language}/`))
    .flatMap(([path, texts]) =>
      Object.keys(texts)
        .filter((key) => texts[key]!.trim())
        .map((key) => `${path.split('/').pop()}: ${key}`),
    )
    .sort();
}

test('every text exists in every language', () => {
  expect(textsIn('en')).toContain('board.ts: flip');
  for (const language of Object.keys(languages)) {
    expect(textsIn(language), language).toEqual(textsIn('en'));
  }
});
