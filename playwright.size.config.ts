import { defineConfig, devices } from '@playwright/test';
import e2e, { buildAndServe } from './playwright.config';

export default defineConfig({
  ...e2e,
  testIgnore: [],
  testMatch: 'size.spec.ts',
  webServer: buildAndServe('dist', 'production'),
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
});
