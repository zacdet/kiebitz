import { defineConfig, devices } from '@playwright/test';
import { zoneWhereItIsLateMorning } from './scripts/daytime';

// The test processes read this file again, maybe an hour later, and have to get the same zone. They
// calculate with dates as well, so it is theirs, too.
process.env.TZ = process.env.FREIBAUER_ZONE ??= zoneWhereItIsLateMorning();

export default defineConfig({
  testDir: 'e2e',
  // They have their own commands, `pnpm size` and `pnpm images`.
  testIgnore: ['size.spec.ts', 'images.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Several checkouts may be tested on one machine at the same time, so each run stays small.
  workers: 2,
  timeout: 15_000,
  reporter: 'list',
  // Apart from dist/, because this build also holds pages for tests, and another font.
  webServer: buildAndServe('dist-e2e', 'e2e', [
    // For the arrival of a new version: the same once more, as if it came from a later commit.
    `FREIBAUER_COMMIT=next ${build('dist-e2e-next', 'e2e')}`,
  ]),
  use: {
    baseURL: process.env.FREIBAUER_URL,
    actionTimeout: 5_000,
    timezoneId: process.env.FREIBAUER_ZONE,
    // What a browser has kept would come before what a test has prepared. e2e/support/website.ts
    // allows it where that is what a test is about.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Without this, every letter is a whole number of pixels wide on Linux, but not on a Mac.
        launchOptions: { args: ['--font-render-hinting=none'] },
      },
    },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
});

/**
 * Builds the app into a folder and serves it from there. Port 0 lets the system pick a free port,
 * so that runs in different checkouts never meet. Playwright reads the address from Vite's output,
 * which must be free of colour codes, into FREIBAUER_URL, where the test processes find it.
 */
export function buildAndServe(folder: string, mode: string, before: string[] = []) {
  const serve = `pnpm exec vite preview --outDir ${folder} --host 127.0.0.1 --port 0`;
  return {
    command: [...before, build(folder, mode), serve].join(' && '),
    env: { FORCE_COLOR: '0', NO_COLOR: '1' },
    wait: { stdout: /Local:\s+(?<freibauer_url>http:\/\/\S+)/ },
  };
}

function build(folder: string, mode: string): string {
  return `pnpm exec vite build --mode ${mode} --outDir ${folder}`;
}
