import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative addresses, so that one build works at any path: on the website and inside the Mac app.
  base: './',
  plugins: [svelte()],
  server: {
    // Other checkouts of this repository may live here. Their changes must not reload this one.
    watch: { ignored: ['**/.claude/**'] },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
