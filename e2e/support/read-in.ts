import { expect, type Page } from '@playwright/test';

/** Chooses a file with games that were played elsewhere, as the player does. It may lie on the disk. */
export async function chooseGames(page: Page, games: string | { path: string }): Promise<void> {
  const dialog = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^Choose (a|another) file$/ }).click();
  const chooser = await dialog;
  // Without this one, the file would be grey on an iPhone.
  expect(await chooser.element().getAttribute('accept')).toContain('application/octet-stream');
  if (typeof games !== 'string') return chooser.setFiles(games.path);
  await chooser.setFiles({
    name: 'games.pgn',
    mimeType: 'application/x-chess-pgn',
    buffer: Buffer.from(games),
  });
}
