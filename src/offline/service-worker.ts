/**
 * Keeps the website in the browser, so that it works without the internet. The browser runs this
 * apart from the pages, and every page and file of the website is asked for here first.
 *
 * A mistake in here would stay with everyone who has been on the website, so it sticks to this:
 * - A version counts once every one of its files is here. Until then the one before goes on.
 * - From then on, whoever opens the website gets the new version. A page that is open is left
 *   alone and still finds the files of its own version, because their names change with what is in
 *   them. Only the few whose names never change, such as `licenses.json`, are always those of the
 *   version that counts.
 * - On every visit the browser asks the server for this script, whatever the script does, and starts
 *   a changed one at once. So once a mistake is corrected, it lasts for one more visit at most.
 */
declare const self: ServiceWorkerGlobalScope;

/** Filled in by `scripts/service-worker.ts`: the commit, and all files with their checksums. */
declare const COMMIT: string;
declare const FILES: Record<string, string>;

// The build puts the whole list wherever this name stands, so it stands only here.
const files = FILES;

/** All websites under one address share this storage. Only the name tells whose something is. */
const OURS = 'freibauer ';
const CACHE = OURS + COMMIT;

/** Where the website lies. Next to it there may be others. */
const HERE = new URL('./', self.location.href);

self.addEventListener('install', (event) => {
  event.waitUntil(saveAll().then(() => self.skipWaiting()));
});

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (origin !== HERE.origin || !pathname.startsWith(HERE.pathname)) return;
  event.respondWith(answer(event.request, pathname.slice(HERE.pathname.length) || 'index.html'));
});

self.addEventListener('message', (event) => {
  event.waitUntil(welcome(event.data).then((ready) => event.ports[0]!.postMessage(ready)));
});

async function answer(request: Request, path: string): Promise<Response> {
  const saved = files[path]
    ? find(keyOf(path))
    : // Maybe it belongs to the version that a page is still running.
      find(new URL(path, HERE).href, { ignoreSearch: true });
  // If the browser cannot get at it, the website still works, only not without the internet.
  return (await saved.catch(() => undefined)) ?? fetch(request);
}

/** A page has started. Says whether everything it may ever need is here. */
async function welcome(commit: string): Promise<boolean> {
  try {
    // On the very first visit and after a hard reload, the page has come straight from the server.
    // From now on it asks here first as well, and is among those that are open.
    await self.clients.claim();
    if (commit !== COMMIT) return false;
    // Somebody may have cleared some of it away.
    await saveAll();
  } catch {
    return false;
  }
  // With no other page open, nobody needs the files of older versions any more.
  if ((await self.clients.matchAll()).length === 1) await tidyUp();
  return true;
}

/** Saves every file that is not here yet. Fails if it does not get one of them. */
async function saveAll(): Promise<void> {
  const cache = await caches.open(CACHE);
  const saved = new Set((await cache.keys()).map(({ url }) => url));
  const missing = Object.keys(files).filter((path) => !saved.has(keyOf(path)));
  await Promise.all(
    missing.map(async (path) => {
      // An older version may have had the very same file.
      const file = (await find(keyOf(path))) ?? (await download(path));
      await cache.put(keyOf(path), file);
    }),
  );
}

function download(path: string): Promise<Response> {
  return fetch(new URL(path, HERE), {
    // For some minutes, browsers go on using the file they have got from the last version.
    cache: 'no-cache',
    // Nothing else gets in, be it from another version or a page that says "not found".
    integrity: files[path]!,
    // Browsers refuse to open a page if its answer came from another address than they asked for.
    redirect: 'error',
  });
}

/** Removes all older versions. A newer one, which may just be arriving, comes after this one. */
async function tidyUp(): Promise<void> {
  const versions = await ourCaches();
  const older = versions.slice(0, versions.indexOf(CACHE));
  await Promise.all(older.map((name) => caches.delete(name)));
}

/** Looks for something in every version that is here. */
async function find(address: string, options?: CacheQueryOptions): Promise<Response | undefined> {
  for (const cacheName of await ourCaches()) {
    const found = await caches.match(address, { ...options, cacheName });
    if (found) return found;
  }
  return undefined;
}

/** The versions that are here, in the order in which they came. */
async function ourCaches(): Promise<string[]> {
  return (await caches.keys()).filter((name) => name.startsWith(OURS));
}

/** The address under which a file is saved. It says what is in the file, not only its name. */
function keyOf(path: string): string {
  return new URL(`${path}?${files[path]}`, HERE).href;
}

export {};
