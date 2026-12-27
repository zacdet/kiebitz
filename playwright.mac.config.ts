import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/** Every run has a folder of its own, so that several can run at the same time. */
const folder = (process.env.FREIBAUER_CHECK ??= newFolder());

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
    { name: 'checks', testIgnore: 'measures.spec.ts' },
    // At the end and one by one, when nothing else keeps the Mac busy.
    { name: 'measures', testMatch: 'measures.spec.ts', dependencies: ['checks'], workers: 1 },
  ],
});

/** A folder that is gone after the run. If something has failed, it stays for a closer look. */
function newFolder(): string {
  // WebKit cannot do anything with links, so this is where the folder really is.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'freibauer-check-')));
  process.on('exit', (code) => {
    if (code === 0) rmSync(folder, { recursive: true });
    else console.log(`More about it is in ${folder}`);
  });
  return folder;
}
