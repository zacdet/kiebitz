import { expect, test } from 'vitest';
import { preferredLanguage } from './language.svelte';

test('takes the first language the browser asks for that the app speaks', () => {
  expect(preferredLanguage(['de-AT', 'en'])).toBe('de');
  expect(preferredLanguage(['fr-CH', 'en-GB', 'de'])).toBe('en');
  expect(preferredLanguage(['fr', 'DE'])).toBe('de');
});

test('speaks English to everyone else', () => {
  expect(preferredLanguage(['fr', 'den'])).toBe('en');
  expect(preferredLanguage([])).toBe('en');
});
