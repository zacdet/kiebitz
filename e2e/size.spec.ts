import { randomBytes } from 'node:crypto';
import { basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

/** How many bytes of JavaScript the first page may load, packed with gzip. */
const LIMIT = 150_000;

for (const [name, address] of [
  ['the start page', './#start'],
  ['what a new player gets to see first', './'],
] as const) {
  test(`${name} stays within its limit of JavaScript`, async ({ page }) => {
    const scripts = await scriptsLoadedBy(page, address);
    for (const { name, size } of scripts) console.log(`${kilobytes(size)}  ${name}`);
    console.log(`${kilobytes(sum(scripts))}  of ${LIMIT / 1000} kB`);
    expect(scripts).not.toEqual([]);
    expect(sum(scripts)).toBeLessThanOrEqual(LIMIT);
  });
}

test('scripts that are loaded much later count as well', async ({ page }) => {
  const files: Record<string, { contentType: string; body: string }> = {
    'page.html': {
      contentType: 'text/html',
      // Two pauses in a row
      body: `<script type="module">
        setTimeout(() => setTimeout(() => import('./later.js'), 60_000), 60_000);
      </script>`,
    },
    'later.js': {
      contentType: 'text/javascript',
      // Something that happens again and again, but loads nothing at first
      body: `let round = 0;
        setInterval(() => ++round === 3 && import('./much-later.js'), 60_000);`,
    },
    'much-later.js': {
      contentType: 'text/javascript',
      // Random bytes cannot be packed, only the base64 around them.
      body: `// ${randomBytes(LIMIT).toString('base64')}`,
    },
  };
  await page.route('**/oversized/*', (route) =>
    route.fulfill(files[basename(new URL(route.request().url()).pathname)]!),
  );
  expect(sum(await scriptsLoadedBy(page, './oversized/page.html'))).toBeGreaterThan(LIMIT);
});

type Script = { name: string; size: number };

/** Opens a page and waits until it loads nothing more, even if it takes its time with that. */
async function scriptsLoadedBy(page: Page, address: string): Promise<Script[]> {
  const scripts: Promise<Script>[] = [];
  page.on('response', (response) => {
    if (!response.headers()['content-type']?.includes('javascript')) return;
    const name = basename(new URL(response.url()).pathname);
    scripts.push(response.body().then((body) => ({ name, size: gzipSync(body).length })));
  });
  await page.clock.install();
  await page.goto(address, { waitUntil: 'networkidle' });
  let known: number;
  do {
    known = scripts.length;
    // For the page ten minutes go by, with everything it does in them. Loading takes real time.
    await page.clock.runFor('10:00');
    await page.waitForTimeout(1_000);
  } while (scripts.length > known);
  return Promise.all(scripts);
}

const sum = (scripts: Script[]) => scripts.reduce((total, { size }) => total + size, 0);

const kilobytes = (bytes: number) => `${(bytes / 1000).toFixed(1).padStart(7)} kB`;
