import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Pack } from '../../src/exercise/puzzle';
import { playedAt } from '../../src/home/played.test-support';
import { toFile } from '../../src/progress/file';
import type { Result } from '../../src/progress/result';
import { readIn } from './progress';

/** Opens the start page after this progress was read in. */
export async function openHome(page: Page, results: Result[]): Promise<void> {
  await page.goto('./#progress');
  await readIn(page, toFile(results));
  await expect(page.getByRole('status')).toHaveText(`New results: ${results.length}`);
  await page.getByRole('link', { name: 'Freibauer' }).click();
}

/** Checks which round the start page suggests, and why. Returns the button that starts it. */
export async function suggests(page: Page, round: string, why: string): Promise<Locator> {
  const button = page.getByRole('link', { name: round, exact: true });
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleDescription(why);
  await expect(page.getByText(why, { exact: true })).toBeVisible();
  return button;
}

/** Waits until the start page says what is next. By then, it has had a look at the results. */
export const suggestsSomething = (page: Page): Promise<void> =>
  expect(page.locator('#why')).toBeVisible();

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
export const missedAgain = [
  'Your mistakes',
  '6 puzzles that you have missed are due again.',
] as const;
