import { defineConfig, devices } from '@playwright/test';

// Built apart from dist/, because it holds pages for tests as well.
const site = 'dist-e2e';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Several checkouts may be tested on one machine at the same time, so each run stays small.
  workers: 2,
  timeout: 15_000,
  reporter: 'list',
  // The tests see the finished build. Port 0 lets the system pick a free port, so that runs in
  // different checkouts never meet. Playwright reads the address from Vite's output, which must be
  // free of colour codes, into FREIBAUER_URL, where the test processes find it.
  webServer: {
    command: `pnpm exec vite build --mode e2e --outDir ${site} && pnpm exec vite preview --outDir ${site} --host 127.0.0.1 --port 0`,
    env: { FORCE_COLOR: '0', NO_COLOR: '1' },
    wait: { stdout: /Local:\s+(?<freibauer_url>http:\/\/\S+)/ },
  },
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
