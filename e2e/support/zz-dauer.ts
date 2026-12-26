import { devices, expect, test, type Page } from '@playwright/test';
import { openBoard } from './board';

// Nur eine Messung, kommt wieder heraus.
type Variant = readonly [string, { width: number; height: number }, number | undefined, number];
const line =
  'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6';
const frames = (page: Page, count: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        const next = (left: number) =>
          left ? requestAnimationFrame(() => next(left - 1)) : done();
        next(count);
      }),
    count,
  );

export function measure([name, viewport, deviceScaleFactor, wait]: Variant): void {
  test(`Dauer: ${name}`, async ({ browser, browserName, baseURL }) => {
    test.setTimeout(90_000);
    const device = devices[browserName === 'webkit' ? 'Desktop Safari' : 'Desktop Chrome'];
    const context = await browser.newContext({
      ...device,
      baseURL: baseURL!,
      locale: 'en-GB',
      viewport,
      ...(deviceScaleFactor && { deviceScaleFactor }),
    });
    const page = await context.newPage();
    const board = await openBoard(page);
    const spent: Record<string, number> = {};
    const timed = async <T>(phase: string, work: Promise<T>): Promise<T> => {
      const start = performance.now();
      const result = await work;
      spent[phase] = (spent[phase] ?? 0) + performance.now() - start;
      return result;
    };
    const start = performance.now();
    for (const move of line.split(' ')) {
      const from = await timed('Ort', board.point(move.slice(0, 2)));
      await timed('hin', page.mouse.move(from.x, from.y));
      await timed('drücken', page.mouse.down());
      const to = await timed('Ort', board.point(move.slice(2)));
      await timed('ziehen', page.mouse.move(to.x, to.y));
      await timed('Bild vor', frames(page, wait));
      await timed('loslassen', page.mouse.up());
      await timed('Bild nach', frames(page, wait));
    }
    const total = performance.now() - start;
    await expect(page.getByRole('status')).toHaveText('Stalemate');
    const parts = Object.entries(spent).map(([phase, ms]) => `${phase} ${Math.round(ms / 19)}`);
    console.log(
      `DAUER ${browserName} | ${name} | ${(total / 1000).toFixed(1)} s | je Zug ${Math.round(total / 19)} ms: ${parts.join(', ')}`,
    );
    await context.close();
  });
}
