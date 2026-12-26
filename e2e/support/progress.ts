import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

/** Saves the progress from its page, as the player does. Returns the name of the file and what is in it. */
export async function save(page: Page): Promise<{ name: string; content: string }> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as a file' }).click();
  const file = await download;
  return { name: file.suggestedFilename(), content: readFileSync(await file.path(), 'utf8') };
}

/** Reads a file in on the page for progress, as the player does. */
export async function readIn(page: Page, content: string): Promise<void> {
  const dialog = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Read in a file' }).click();
  const file = {
    name: 'progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content),
  };
  await (await dialog).setFiles(file);
}
