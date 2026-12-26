import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  // Relative addresses, so that one build works at any path: on the website and inside the Mac app.
  base: './',
  plugins: [svelte()],
  build: {
    rolldownOptions: {
      // The browser tests also need pages of their own, for what the app does not show.
      input:
        mode === 'e2e'
          ? ['index.html', 'e2e/pages/board.html', 'e2e/pages/storage.html']
          : 'index.html',
    },
  },
  server: {
    // Other checkouts of this repository may live in here. Their changes must not reload this one.
    // The whole path matters: this checkout may itself be one of those.
    watch: { ignored: [resolve(import.meta.dirname, '.claude/**')] },
  },
  test: {
    include: ['{src,content,scripts}/**/*.test.ts'],
  },
}));
