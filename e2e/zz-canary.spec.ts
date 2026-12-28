import { test } from '@playwright/test';

/** Runs in the page: widths of texts as they are, frame by frame from the moment they are there. */
function watch() {
  const frames: { time: number; width: number; status: string }[] = [];
  Object.assign(globalThis, { frames });
  const look = () => {
    const title = document.querySelector('h2');
    if (title) {
      const range = document.createRange();
      range.selectNodeContents(title);
      frames.push({
        time: Math.round(performance.now()),
        width: range.getBoundingClientRect().width,
        status: document.fonts.status,
      });
    }
    if (frames.length < 40) requestAnimationFrame(look);
  };
  look();
}

for (const scale of [1, 2]) {
  test.describe(`scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale, locale: 'de-DE' });
    test(`widths ${scale}`, async ({ page, browserName }) => {
      await page.addInitScript(watch);
      for (const round of [1, 2, 3]) {
        await page.goto('./#sources');
        if (round > 1) await page.reload();
        await page.waitForFunction(() => (globalThis as any).frames?.length >= 40);
        const frames = await page.evaluate(() => (globalThis as any).frames);
        const widths = [...new Set(frames.map((one: any) => one.width))];
        console.log(
          `FRAMES ${browserName} x${scale} #${round}: ${JSON.stringify(widths)} first at ${frames[0].time} ms, status ${frames[0].status}`,
        );
      }
      const texts = await page.evaluate(() => {
        const found: Record<string, number> = {};
        for (const [name, style] of [
          ['16 normal', 'font-size: 16px'],
          ['16 bold', 'font-size: 16px; font-weight: 600'],
          ['13 normal', 'font-size: 13px'],
          ['20 bold', 'font-size: 20px; font-weight: 600'],
          ['32 normal', 'font-size: 32px'],
        ] as const) {
          const box = document.createElement('span');
          box.style.cssText = `position: absolute; white-space: nowrap; ${style}`;
          box.textContent = 'Springer schlägt f7 ✓ ✗ – „Nächste Aufgabe“ 1234567890';
          document.body.append(box);
          found[name] = box.getBoundingClientRect().width;
          box.remove();
        }
        return found;
      });
      console.log(
        `FONTTIME ${browserName} ${await page.evaluate(() => JSON.stringify([(globalThis as any).fontTime, (globalThis as any).parts]))} ms`,
      );
      console.log(`WIDTHS ${browserName} x${scale}: ${JSON.stringify(texts)}`);
    });
  });
}
