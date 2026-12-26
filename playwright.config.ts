import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // Has its own command, `pnpm size`.
  testIgnore: 'size.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Several checkouts may be tested on one machine at the same time, so each run stays small.
  workers: 2,
  timeout: 15_000,
  reporter: 'list',
  // Apart from dist/, because this build also holds pages for tests.
  webServer: buildAndServe('dist-e2e', 'e2e'),
  use: {
    baseURL: process.env.FREIBAUER_URL,
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
});

/**
 * Builds the app into a folder and serves it from there. Port 0 lets the system pick a free port,
 * so that runs in different checkouts never meet. Playwright reads the address from Vite's output,
 * which must be free of colour codes, into FREIBAUER_URL, where the test processes find it.
 */
export function buildAndServe(folder: string, mode: string) {
  return {
    command:
      `pnpm exec vite build --mode ${mode} --outDir ${folder} && ` +
      `pnpm exec vite preview --outDir ${folder} --host 127.0.0.1 --port 0`,
    env: { FORCE_COLOR: '0', NO_COLOR: '1' },
    wait: { stdout: /Local:\s+(?<freibauer_url>http:\/\/\S+)/ },
  };
}
