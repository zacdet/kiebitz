import { expect, type Page } from '@playwright/test';
import type { Box, Point } from './board';

/** How bright a spot is, from 0 (black) to 1 (white). */
export async function brightness(page: Page, spot: Point): Promise<number> {
  const [colour] = await colours(page, { ...spot, width: 2, height: 2 });
  return colour!.reduce((sum, part) => sum + part, 0) / 3;
}

/**
 * How well something can be told from what it lies on, from 1 (not at all) to 21 (black on white).
 * Compares the top left corner of an area with the spot that differs most from it.
 */
export async function contrast(page: Page, area: Box): Promise<number> {
  const [corner, ...others] = await colours(page, area);
  return Math.max(1, ...others.map((other) => ratio(corner!, other)));
}

/** The same for two spots: how well one can be told from the other. */
export async function contrastBetween(page: Page, one: Point, other: Point): Promise<number> {
  const [first] = await colours(page, { ...one, width: 2, height: 2 });
  const [second] = await colours(page, { ...other, width: 2, height: 2 });
  return ratio(first!, second!);
}

/** From where to where the squares of a board are green in an area. */
export async function greenPart(page: Page, area: Box): Promise<{ from: number; to: number }> {
  const pixels = await colours(page, area);
  const width = pixels.length / area.height;
  // On light and on dark squares, green is much stronger than blue only there.
  const places = pixels.flatMap(([, green, blue], i) => (green! - blue! > 0.27 ? [i % width] : []));
  expect(places, 'nothing is green').not.toEqual([]);
  return { from: area.x + Math.min(...places), to: area.x + Math.max(...places) + 1 };
}

/** Red, green and blue of every pixel as the player sees it, each from 0 to 1. */
async function colours(page: Page, area: Box): Promise<number[][]> {
  // WebKit leaves the squares of the board out of a picture that is one pixel wide or high.
  expect(Math.min(area.width, area.height)).toBeGreaterThanOrEqual(2);
  const picture = await page.screenshot({ clip: area, scale: 'css' });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    canvas.drawImage(image, 0, 0);
    const { data } = canvas.getImageData(0, 0, image.width, image.height);
    return Array.from({ length: data.length / 4 }, (_, i) =>
      [0, 1, 2].map((part) => data[4 * i + part]! / 255),
    );
  }, picture.toString('base64'));
}

/** The contrast between two colours, as the web's rules for it (WCAG) define it. */
function ratio(one: number[], other: number[]): number {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

/** The brightness to the human eye, as the same rules define it. */
function luminance(colour: number[]): number {
  const [red, green, blue] = colour.map((part) =>
    part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}
