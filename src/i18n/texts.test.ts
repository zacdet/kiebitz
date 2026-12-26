import { expect, test } from 'vitest';
import { missingTexts } from './missingTexts';

test('a text that one language lacks is missing', () => {
  const files = {
    './de/board.ts': { back: 'Zurück' },
    './en/board.ts': { back: 'Back', flip: 'Flip board' },
  };
  expect(missingTexts(files)).toEqual(['de/board: flip']);
});

test('a file that one language lacks is missing with all its texts', () => {
  const files = { './de/board.ts': { back: 'Zurück', flip: 'Brett drehen' } };
  expect(missingTexts(files)).toEqual(['en/board: back', 'en/board: flip']);
});

test('an empty text is missing', () => {
  const files = { './de/board.ts': { back: ' ' }, './en/board.ts': { back: 'Back' } };
  expect(missingTexts(files)).toEqual(['de/board: back']);
});

test('no text of the app is missing', () => {
  const files = import.meta.glob<Record<string, string>>('./*/*.ts', {
    eager: true,
    import: 'default',
  });
  expect(Object.keys(files)).toContain('./en/board.ts');
  expect(missingTexts(files)).toEqual([]);
});
