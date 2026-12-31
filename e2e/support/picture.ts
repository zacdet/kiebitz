import type { Page } from '@playwright/test';
import { writePng } from '../../scripts/png';
import { named, withCopies } from '../../src/image/screenshots.test-support';
import type { Box } from './board';

/** The picture of somebody, next to the board that the app has found on it */
export const picture = (page: Page) =>
  page.getByRole('group', { name: /^(Your picture|Dein Bild)$/ });

/** On three squares of this picture, one sees the king and what stands there both at once. */
export const unclear = () =>
  writePng(withCopies(named('first/light-1'), { a7: 'g7', b6: 'g7', e5: 'g7' }, 0.5));

/** Draws a frame around something, about as well as people do it. */
export async function drawFrame(page: Page, { x, y, width, height }: Box) {
  await page.mouse.move(x - 2, y - 3);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 3 });
  // Another finger that leaves the screen does not end it.
  await picture(page).dispatchEvent('pointerup', { pointerId: 99 });
  await page.mouse.move(x + width + 3, y + height + 2, { steps: 3 });
  await page.mouse.up();
}
