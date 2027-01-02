import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { newCheckFolder } from './mac/check-folder';

/** Every run has a folder of its own, so that several can run at the same time. */
const folder = (process.env.FREIBAUER_CHECK ??= newFolder());

/**
 * Whether this is the whole check, and not only what somebody has named after `pnpm mac:check`. The
 * test processes get other arguments, so they have to hear of it.
 */
const isWhole = (process.env.FREIBAUER_CHECK_PART ??= namesPart() ? 'yes' : 'no') === 'no';

export default defineConfig({
  testDir: 'mac/check',
  outputDir: join(folder, 'results'),
  globalSetup: './mac/check/setup.ts',
  fullyParallel: true,
  workers: 2,
  // While the Mac is busy with something else, WebKit may stand still for many seconds.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  projects: [
    // What is called a teardown here comes after the checks even if one of them has failed. But it
    // would also come after a single one.
    { name: 'checks', testIgnore: 'measures.spec.ts', teardown: isWhole ? 'measures' : undefined },
    // At the end and one by one, when nothing else keeps the Mac busy.
    {
      name: 'measures',
      testMatch: 'measures.spec.ts',
      dependencies: isWhole ? [] : ['checks'],
      workers: 1,
    },
  ],
});

/** A folder that is gone after the run. If something has failed, it stays for a closer look. */
function newFolder(): string {
  const folder = newCheckFolder(tmpdir());
  process.on('exit', (code) => {
    if (code === 0) rmSync(folder, { recursive: true });
    else console.log(`More about it is in ${folder}`);
  });
  return folder;
}

/** How many tests run side by side changes nothing about which ones do. */
function namesPart(): boolean {
  const added = process.argv.slice(process.argv.indexOf('playwright.mac.config.ts') + 1);
  return added.some((argument) => !argument.startsWith('--workers='));
}
