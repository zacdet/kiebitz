import { readdirSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { test as base } from '@playwright/test';

const types: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

/** The app as it is on GitHub Pages, but tests can switch it off or put another version online. */
export class Website {
  /**
   * GitHub Pages lets browsers use a file for ten minutes without asking again. With `no-store`,
   * they have nothing but what the app has saved.
   */
  cacheControl = 'max-age=600';
  /** Files it answers for only when these are over. If one fails, the file is not found. */
  readonly delays = new Map<string, Promise<void>>();
  /** Files of which the service worker gets the second half only when these are over. */
  readonly halves = new Map<string, Promise<void>>();
  /** Files it answers for with something else than the build has. */
  readonly contents = new Map<string, string>();
  /** What it has been asked for so far. */
  readonly asked = new Set<string>();
  readonly address: string;

  private constructor(
    private readonly server: Server,
    private folder: string,
  ) {
    this.address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/freibauer/`;
    server.on('request', async (request, response) => {
      const { pathname } = new URL(request.url!, 'http://localhost');
      const [, path] = pathname.match(/^\/freibauer\/(.*)$/) ?? [];
      const file = path === '' ? 'index.html' : path;
      try {
        if (!file || isHidden(file)) throw new Error('There is nothing here');
        this.asked.add(file);
        await this.delays.get(file);
        const content = Buffer.from(
          this.contents.get(file) ?? (await readFile(join(this.folder, file))),
        );
        response.writeHead(200, {
          'content-type': types[extname(file)] ?? 'application/octet-stream',
          'cache-control': this.cacheControl,
          // It must not keep browsers from finding a file they have saved.
          vary: 'Accept-Encoding',
        });
        const half = this.halves.get(file);
        if (half && request.headers.referer?.endsWith('/sw.js')) {
          response.write(content.subarray(0, content.length / 2));
          await half;
          response.end(content.subarray(content.length / 2));
        } else {
          response.end(content);
        }
      } catch {
        response.writeHead(404, { 'content-type': 'text/html' }).end('<h1>404</h1>');
      }
    });
  }

  /** Puts a build online, at an address of its own. */
  static async start(build: string): Promise<Website> {
    const server = createServer();
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    return new Website(server, folderOf(build));
  }

  /** Puts another build online. Nothing of the last one is left. */
  publish(build: string): void {
    this.folder = folderOf(build);
  }

  /** All files of the app. The other two are for the browser, which has to ask for them online. */
  get files(): string[] {
    return readdirSync(this.folder, { recursive: true, encoding: 'utf8' })
      .filter((path) => statSync(join(this.folder, path)).isFile())
      .filter((path) => path !== 'sw.js' && path !== 'version.json' && !isHidden(path));
  }

  /** From now on, nothing answers. */
  async stop(): Promise<void> {
    if (!this.server.listening) return;
    const closed = new Promise((done) => this.server.close(done));
    this.server.closeAllConnections();
    await closed;
  }
}

const folderOf = (build: string) => join(import.meta.dirname, '../..', build);

/** The commit that the app was built from for this run. By now, there may be a later one. */
export const builtFrom = (): string =>
  JSON.parse(readFileSync(join(folderOf('dist-e2e'), 'version.json'), 'utf8')).commit;

/** Such files never get to GitHub Pages. */
const isHidden = (path: string) => path.split('/').some((name) => name.startsWith('.'));

/** Every test gets a website for itself, and the browser may keep what comes from it. */
export const test = base.extend<{ website: Website }>({
  website: async ({}, use) => {
    const website = await Website.start('dist-e2e');
    await use(website);
    await website.stop();
  },
  baseURL: ({ website }, use) => use(website.address),
  serviceWorkers: ({}, use) => use('allow'),
});
