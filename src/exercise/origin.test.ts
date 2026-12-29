import { expect, test } from 'vitest';
import de from '../i18n/de/exercise';
import en from '../i18n/en/exercise';
import { origin } from './origin';

test('the app says against whom the player made the blunder, and how long ago', () => {
  const blunder = { opponent: { number: 3, version: 0 }, time: +new Date(2026, 11, 20, 18) };
  const now = new Date(2026, 11, 24, 9);
  expect(origin(blunder, now, de, 'de')).toBe('Aus deiner Partie gegen Gegner 3, vor 4 Tagen');
  expect(origin(blunder, now, en, 'en')).toBe('From your game against opponent 3, 4 days ago');
});
