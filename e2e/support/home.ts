import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Pack } from '../../src/exercise/puzzle';
import type { KeptEntry } from '../../src/game/entry';
import { playedAt } from '../../src/home/played.test-support';
import type { Result } from '../../src/progress/result';
import { keep } from './progress';
import { tab } from './tabs';

const HOUR = 60 * 60 * 1000;

/** Opens the start page after this progress was read in. */
export async function openHome(page: Page, results: Result[], games?: KeptEntry[]): Promise<void> {
  await keep(page, results, games);
  await tab(page, 'Start').click();
}

/**
 * Checks what the start page suggests, and why. Returns the button that begins it, or goes on with
 * it. On its own it only says that, but a screen reader also says with what.
 */
export async function suggests(
  page: Page,
  name: string,
  why: string,
  does: 'Begin' | 'Continue' = 'Begin',
): Promise<Locator> {
  const inGerman = { Begin: 'Beginnen', Continue: 'Fortsetzen' }[does];
  await expect(page.getByRole('heading', { name, exact: true, level: 2 })).toBeVisible();
  const button = page.getByRole('main').getByRole('link').first();
  await expect(button).toHaveText(new RegExp(`^(${does}|${inGerman})$`));
  await expect(button).toHaveAccessibleName(`${await button.innerText()} ${name}`);
  await expect(button).toHaveAccessibleDescription(why);
  await expect(page.getByText(why, { exact: true })).toBeVisible();
  return button;
}

/** Its other links, in English and in this order. */
export const otherLinks = ['Sources'];

/** Goes to the single puzzles from any page, as the player does. */
export async function solvePuzzles(page: Page): Promise<void> {
  await tab(page, 'Practise').click();
  await page.getByRole('link', { name: /^(Single puzzle|Einzelne Aufgabe)/ }).click();
}

/** Waits until the start page says what is next. By then, it has had a look at the results. */
export const suggestsSomething = (page: Page): Promise<void> =>
  expect(page.locator('#why')).toBeVisible();

/**
 * The test and two more rounds, until an hour ago. A game is next, and for want of others, opponent
 * 4 suits the player.
 */
export const threeRounds = (now = Date.now()): Result[] => [
  ...playedAt(
    now - 3 * HOUR,
    { kind: 'test', round: 'test' },
    { tactics: [4, 7], calculation: [4, 7], endgame: [3, 6] },
  ),
  ...playedAt(
    now - 2 * HOUR,
    { kind: 'exercise', round: 'exercise', exercise: 'punish' },
    { tactics: [6, 10] },
  ),
  ...playedAt(now - HOUR, { kind: 'mixed', round: 'mixed' }, { tactics: [6, 10] }),
];

/** What it suggests as long as there are too few results to compare the areas. */
export const goodStart = [
  'Tactics: Punish mistakes',
  'Until you have played more, tactics are a good start.',
] as const;

const { puzzles }: Pack = JSON.parse(readFileSync('content/puzzles/tactics-1400.json', 'utf8'));

/** Six puzzles that come with the app. All of them were missed in a mixed round at this time. */
export const missedAt = (time: number): Result[] =>
  playedAt(time, { kind: 'mixed', round: 'missed' }, { tactics: [0, 6] }).map((result, i) => {
    const { id, rating, deviation } = puzzles[i]!;
    return { ...result, puzzle: { id, rating, deviation, area: 'tactics' } };
  });

/** What it suggests for them once they are due. */
export const missedAgain = ['Your mistakes', '6 of your mistakes are due again.'] as const;
