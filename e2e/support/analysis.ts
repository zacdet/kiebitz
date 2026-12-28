import type { Page } from '@playwright/test';
import { addressOf } from '../../src/analysis/address';
import { position } from '../../src/why/play.test-support';
import { ScreenBoard } from './board';
import { replaceEngine, watchEngine, type later } from './engine';

export const status = (page: Page) => page.getByRole('status');
export const best = (page: Page) =>
  page.getByRole('list', { name: /^(Best moves for|Beste Züge für) / }).getByRole('button');
export const moves = (page: Page) =>
  page.getByRole('list', { name: /^(Moves|Züge)$/ }).getByRole('button');

/**
 * Opens the analysis board with this position. In place of the engine, something else finds these.
 * Also returns what the app has told it so far, and whether it still looks for something.
 */
export async function openWith(
  page: Page,
  fen: string,
  findings: (string[] | ReturnType<typeof later> | undefined)[] = [],
) {
  // The engine starts as soon as the analysis board is there. So another page comes first.
  await page.goto('./#sources');
  const told = await replaceEngine(page, ...findings);
  const isSearching = await watchEngine(page);
  await page.goto(`./${addressOf(position(fen))}`);
  const board = new ScreenBoard(page);
  await board.shows(fen.split(' ')[0]!);
  return { board, told, isSearching };
}
