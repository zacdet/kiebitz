import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { build, type Plugin } from 'vite';

/**
 * Writes `version.json`, which names the commit, and `sw.js`, which keeps the app in the browser.
 * That one comes last and lists every file the build has by then. So whatever is added to the app
 * works offline as well, without anybody having to think of it.
 */
export function serviceWorker(commit: string): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle() {
      const source = JSON.stringify({ commit });
      this.emitFile({ type: 'asset', fileName: 'version.json', source });
    },
    writeBundle: {
      sequential: true,
      order: 'post',
      async handler({ dir }) {
        const paths = readdirSync(dir!, { recursive: true, encoding: 'utf8' })
          .filter((path) => statSync(join(dir!, path)).isFile())
          // Only the server knows which version is online.
          .filter((path) => path !== 'version.json' && path !== 'sw.js')
          // Servers keep hidden files to themselves, for example what the Finder leaves behind.
          .filter((path) => !/(^|\/)\./.test(path));
        const files = paths.map((path) => [path, checksum(readFileSync(join(dir!, path)))]);
        await build({
          configFile: false,
          logLevel: 'warn',
          define: {
            VERSION: JSON.stringify(commit),
            FILES: JSON.stringify(Object.fromEntries(files)),
          },
          build: {
            outDir: dir,
            emptyOutDir: false,
            copyPublicDir: false,
            rolldownOptions: {
              input: join(import.meta.dirname, '../src/offline/service-worker.ts'),
              output: { format: 'iife', entryFileNames: 'sw.js' },
            },
          },
        });
      },
    },
  };
}

/** As browsers want it: https://www.w3.org/TR/SRI/ */
const checksum = (content: Buffer) =>
  `sha256-${createHash('sha256').update(content).digest('base64')}`;
