import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';

const { resolve } = createRequire(import.meta.url);

/**
 * What runs in the page before anything can be seen. An address in the styles would not do, not even
 * one that contains the whole font: in Chromium, the first texts would appear in another one.
 */
function script(): string {
  const weights = [400, 700].map((weight) => {
    const file = resolve(`@fontsource/dejavu-sans/files/dejavu-sans-latin-${weight}-normal.woff`);
    return [`${weight}`, readFileSync(file, 'base64')];
  });
  return `
for (const [weight, letters] of ${JSON.stringify(weights)}) {
  document.fonts.add(new FontFace('Test', Uint8Array.fromBase64(letters), { weight }));
}`;
}

/**
 * For the browser tests: wherever the app takes the font of the system, they get the same one on
 * every computer. Otherwise a line that just fits on a Mac would break on Linux. Hardly any font
 * needs more room than this one, so what fits here fits elsewhere as well. No test has to ask for it.
 */
export function testFont(): Plugin {
  return {
    name: 'test-font',
    apply: (_, { mode }) => mode === 'e2e',
    transformIndexHtml: () => [{ tag: 'script', children: script(), injectTo: 'head-prepend' }],
    transform: {
      filter: { id: /\.css$/, code: 'system-ui' },
      handler: (code) => code.replaceAll('system-ui', "'Test'"),
    },
  };
}
