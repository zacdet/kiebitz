import type { Page } from '@playwright/test';

type Area = { x: number; y: number; width: number; height: number };

/** How bright the top left corner of an area is, from 0 (black) to 1 (white). */
export async function brightness(page: Page, area: Area): Promise<number> {
  const [corner] = await colours(page, area);
  return corner!.reduce((sum, part) => sum + part, 0) / 3;
}

/**
 * How well something can be told from what it lies on, from 1 (not at all) to 21 (black on white).
 * Compares the top left corner of an area with the spot that differs most from it.
 */
export async function contrast(page: Page, area: Area): Promise<number> {
  const [corner, ...others] = (await colours(page, area)).map(luminance);
  return others.reduce((most, other) => {
    const [dark, light] = corner! < other ? [corner!, other] : [other, corner!];
    return Math.max(most, (light + 0.05) / (dark + 0.05));
  }, 1);
}

/** Red, green and blue of every pixel as the player sees it, each from 0 to 1. */
async function colours(page: Page, area: Area): Promise<number[][]> {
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

/** The brightness to the human eye, as the web's rules for contrast (WCAG) define it. */
function luminance(colour: number[]): number {
  const [red, green, blue] = colour.map((part) =>
    part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}
