import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { engineFile } from './scripts/engine-file.ts';
import { serviceWorker } from './scripts/service-worker.ts';
import { testFont } from './scripts/test-font.ts';

/** What this is built from. Tests set another commit to get a second version of the app. */
const version = {
  commit: process.env.FREIBAUER_COMMIT ?? git('rev-parse', 'HEAD'),
  date: git('log', '-1', '--format=%cI'),
};

export default defineConfig(({ mode }) => ({
  // Relative addresses, so that one build works at any path: on the website and inside the Mac app.
  base: './',
  plugins: [svelte(), engineFile(), serviceWorker(version.commit), testFont()],
  define: { VERSION: JSON.stringify(version) },
  build: {
    // The licence texts of all packages in the app, for the page of sources
    license: { fileName: 'licenses.json' },
    // No browser of today needs this help.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      // The browser tests also need pages of their own, for what the app does not show.
      input:
        mode === 'e2e'
          ? [
              'index.html',
              'e2e/pages/board-and-list.html',
              'e2e/pages/board-for-both.html',
              'e2e/pages/board.html',
              'e2e/pages/engine.html',
              'e2e/pages/parts.html',
              'e2e/pages/storage.html',
              'e2e/pages/worker.html',
            ]
          : 'index.html',
    },
  },
  server: {
    // Other checkouts of this repository may live in here. Their changes must not reload this one.
    // The whole path matters: this checkout may itself be one of those.
    watch: { ignored: [resolve(import.meta.dirname, '.claude/**')] },
  },
  test: {
    include: ['{src,content,scripts}/**/*.test.ts', 'mac/*.test.ts'],
  },
}));

/** What git answers, or nothing where the code came without its history. */
function git(...args: string[]): string {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
