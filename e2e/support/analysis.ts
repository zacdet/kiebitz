import { expect, type Page } from '@playwright/test';
import { addressOf } from '../../src/analysis/address';
import { position } from '../../src/why/play.test-support';
import { ScreenBoard } from './board';
import { replaceEngine, watchEngine, type later } from './engine';

/** What the analysis board shows. The engine itself would take a long time to find them. */
export const bestMoves = ['e2e4', 'd2d4', 'g1f3'].map((move) => `score cp 35 nodes 1 pv ${move}`);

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

/** Hands a file to the page as the browser does. Playwright cannot paste or drop one. */
export async function hand(page: Page, how: 'paste' | 'drop', file: Buffer, type = 'image/png') {
  await page.evaluate(
    ([how, bytes, type]) => {
      const data = new DataTransfer();
      const content = Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0));
      data.items.add(new File([content], 'file', { type }));
      const init = { bubbles: true, cancelable: true };
      const tell = (event: Event) => document.body.dispatchEvent(event);
      if (how === 'paste')
        return tell(new ClipboardEvent('paste', { ...init, clipboardData: data }));
      // The browser lets go of it only if the page has agreed to that before.
      const isRefused = tell(new DragEvent('dragover', { ...init, dataTransfer: data }));
      return isRefused || tell(new DragEvent('drop', { ...init, dataTransfer: data }));
    },
    [how, file.toString('base64'), type] as const,
  );
}

/** Waits until the app has read it. On GitHub, that may take WebKit more than five seconds. */
export const isRead = (page: Page) =>
  expect(status(page)).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
