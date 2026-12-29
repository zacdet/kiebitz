import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Pack } from '../../src/exercise/puzzle';
import type { KeptEntry } from '../../src/game/entry';
import { playedAt } from '../../src/home/played.test-support';
import type { Result } from '../../src/progress/result';
import { keep } from './progress';

const HOUR = 60 * 60 * 1000;

/** Opens the start page after this progress was read in. */
export async function openHome(page: Page, results: Result[], games?: KeptEntry[]): Promise<void> {
  await keep(page, results, games);
  await page.getByRole('link', { name: 'Freibauer' }).click();
}

/** Checks what the start page suggests, and why. Returns the button that starts it. */
export async function suggests(page: Page, name: string, why: string): Promise<Locator> {
  const button = page.getByRole('link', { name, exact: true });
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleDescription(why);
  await expect(page.getByText(why, { exact: true })).toBeVisible();
  return button;
}

/** Its other links, in English and in this order. */
export const otherLinks = ['Practise', 'Play', 'Profile', 'Solve a puzzle', 'Analyse', 'Sources'];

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
