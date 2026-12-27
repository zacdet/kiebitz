import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename } from 'node:path';
import type { Plugin } from 'vite';

const { resolve } = createRequire(import.meta.url);
/** The engine as it comes. The file with the same name and the ending `.wasm` belongs to it. */
export const file = resolve('stockfish/bin/stockfish-19-lite-single.js');
const { version } = JSON.parse(readFileSync(resolve('stockfish/package.json'), 'utf8'));

/** The licence of the engine demands to say so if it was changed, and when. */
const notice = `/*
 * Changed for Freibauer on 2026-12-27: the two lines below this comment were added.
 *
 * Browsers slow down the timers of windows that nobody looks at. The engine waits for one every
 * few milliseconds, so there it would almost stand still. With the first line, it goes on without
 * them. With the second line, whoever has started it learns if the rest of it cannot be loaded.
 *
 * Everything after it is the file ${basename(file)} as it is in version ${version} of the npm
 * package "stockfish".
 */
`;

const change = `{ const c = new MessageChannel(), q = []; c.port1.onmessage = () => { const f = q.shift(); f && f(); }; const z = self.setTimeout; self.setTimeout = (f, t, ...a) => t ? z.call(self, f, t, ...a) : (q.push(() => f(...a)), c.port2.postMessage(0), 0); }
self.onunhandledrejection = ({ reason }) => { throw reason; };
`;

/**
 * Puts the engine into the app as a file of its own, with a small change. Whoever imports its
 * address gets that of the changed file.
 */
export function engineFile(): Plugin {
  const source = notice + change + readFileSync(file, 'utf8');
  /** Where it is while the app is being worked on */
  const address = `/@engine/${basename(file)}`;
  let builds = false;
  return {
    name: 'engine-file',
    configResolved({ command }) {
      builds = command === 'build';
    },
    configureServer({ middlewares }) {
      middlewares.use(address, (_, response) => {
        response.setHeader('content-type', 'text/javascript').end(source);
      });
    },
    load: {
      // It comes before Vite, which would hand out the file as it is.
      order: 'pre',
      filter: { id: /\/stockfish-[^/]*\.js\?url$/ },
      handler() {
        if (!builds) return `export default ${JSON.stringify(address)}`;
        const id = this.emitFile({ type: 'asset', name: basename(file), source });
        return `export default import.meta.ROLLUP_FILE_URL_${id}`;
      },
    },
  };
}
