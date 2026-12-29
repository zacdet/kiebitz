import { expect, test } from 'vitest';
import type { Beginning } from '../game/entry';
import { begin, readIn } from '../game/game.test-support';
import { inFile } from '../game/pgn.test-support';
import de from '../i18n/de/exercise';
import deGame from '../i18n/de/game';
import en from '../i18n/en/exercise';
import enGame from '../i18n/en/game';
import type { Language } from '../i18n/language.svelte';
import { origin } from './origin';

/** Where a blunder comes from, four days after somebody has made it here or read it in. */
const from = (beginning: Beginning, language: Language = 'de') =>
  origin(
    { beginning, time: +new Date(2026, 11, 20, 18) },
    new Date(2026, 11, 24, 9),
    { de: { exercise: de, game: deGame }, en: { exercise: en, game: enGame } }[language],
    language,
  );

test('the app says against whom the player made the blunder, and how long ago', () => {
  const { beginning } = begin('white', { opponent: { number: 3, version: 0 } });
  expect(from(beginning)).toBe('Aus deiner Partie gegen Gegner 3, vor 4 Tagen');
  expect(from(beginning, 'en')).toBe('From your game against opponent 3, 4 days ago');
});

test('in a game from a file, that is a name, and the day on which it was played', () => {
  const readInWith = (headers: Record<string, string>) =>
    readIn(inFile({ White: 'MadeUpPawn', Black: 'Ca$$h $&', ...headers }, '1. e4 0-1'), 'white')[0];
  const words = (headers: Record<string, string>, language?: Language) =>
    from(readInWith(headers) as Beginning, language);
  expect(words({ Date: '2026.12.03' })).toBe('Aus deiner Partie gegen Ca$$h $&, vor 3 Wochen');
  expect(words({ Date: '2026.12.03' }, 'en')).toBe('From your game against Ca$$h $&, 3 weeks ago');
  // Only the player themselves may know when that was.
  expect(words({})).toBe('Aus deiner Partie gegen Ca$$h $&');
  expect(words({ Black: '?', Date: '2024.02.29' })).toBe(
    'Aus deiner Partie gegen Schwarz, vor 2 Jahren',
  );
});
