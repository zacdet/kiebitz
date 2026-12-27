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
 * - Every request gets an answer. On every visit the browser asks the server for this script and
 *   starts a changed one at once, so once a mistake is corrected, it lasts for one more visit at
 *   most. But the browser does that only after it has got the page. A script that keeps it waiting
 *   keeps its own correction out as well. That is the one mistake that must never get in here.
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

/**
 * How long it may take to get the files. While WebKit waits for one, it does not turn to any newer
 * version. Chromium stops everything after five minutes, and this has to clear up before that.
 */
const PATIENCE = 4 * 60 * 1000;

/**
 * How many files it gets at the same time. Whoever starts at once on the first visit needs some of
 * them for the page, and on a slow line that page should not have to wait for all the others.
 */
const AT_ONCE = 4;

self.addEventListener('install', (event) => {
  event.waitUntil(install());
});

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (origin !== HERE.origin || !pathname.startsWith(HERE.pathname)) return;
  event.respondWith(answer(event.request, pathname.slice(HERE.pathname.length) || 'index.html'));
});

self.addEventListener('message', (event) => {
  const page = event.source as Client;
  event.waitUntil(welcome(page, event.data).then((ready) => event.ports[0]!.postMessage(ready)));
});

/** A new version takes over at once, but only with all of its files. */
async function install(): Promise<void> {
  try {
    await saveAll();
  } catch (error) {
    // Half a version is of no use and takes up room. The next visit starts afresh.
    await remove(CACHE);
    throw error;
  }
  await self.skipWaiting();
}

async function answer(request: Request, path: string): Promise<Response> {
  const saved = files[path]
    ? find(keyOf(path))
    : // Maybe it belongs to the version that a page is still running.
      find(new URL(path, HERE).href, { ignoreSearch: true });
  // If the browser cannot get at it, the website still works, only not without the internet.
  const file = (await saved.catch(() => undefined)) ?? (await fetch(request));
  // A worker sees the address of its answer as its own, and that one lacks what followed a `#`. A
  // new answer has no address, and then the one that was asked for counts.
  return request.destination === 'worker' ? new Response(file.body, file) : file;
}

/** A page has started. Says whether everything it may ever need is here. */
async function welcome(page: Client, commit: string): Promise<boolean> {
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
  // With no other page open, nobody needs the files of older versions any more. By now, the page
  // itself may be gone, and the only one left may be such an older one.
  const [first, ...others] = await self.clients.matchAll();
  if (first?.id === page.id && others.length === 0) await tidyUp();
  return true;
}

/** Saves every file that is not here yet. Fails if one of them is not here in the end. */
async function saveAll(): Promise<void> {
  const cache = await caches.open(CACHE);
  const signal = AbortSignal.timeout(PATIENCE);
  const waiting = (await missing()).values();
  const saveOneAfterTheOther = async () => {
    for (const path of waiting) {
      try {
        const key = keyOf(path);
        // An older version may have had the very same file.
        const file = (await find(key)) ?? (await download(path, signal));
        // WebKit may have lost a file but not its name, as in private windows once it has stopped
        // this script. It then drops the new one without saying so, unless the name goes first.
        await cache.delete(key);
        await cache.put(key, file);
      } catch {
        // Then it is among those that are missing in the end.
      }
    }
  };
  // They all take from the same list, so each file is saved once.
  await Promise.all(Array.from({ length: AT_ONCE }, saveOneAfterTheOther));
  // Browsers may say that they have saved something when they have not. So this looks again.
  const failed = await missing();
  if (failed.length > 0) throw new Error(`Could not save ${failed.join(', ')}`);
}

/** The files of this version that are not here, or that the browser cannot get at any more. */
async function missing(): Promise<string[]> {
  const cache = await caches.open(CACHE);
  const saved = new Set((await cache.keys()).map(({ url }) => url));
  return Object.keys(files).filter((path) => !saved.has(keyOf(path)));
}

function download(path: string, signal: AbortSignal): Promise<Response> {
  return fetch(new URL(path, HERE), {
    // For some minutes, browsers go on using the file they have got from the last version.
    cache: 'no-cache',
    // Nothing else gets in, be it from another version or a page that says "not found".
    integrity: files[path]!,
    // On the first visit, a page may ask for the same file in the meantime. Because of the checksum,
    // newer versions of WebKit then give it what has arrived so far, and nothing of the rest. They
    // only do that if both requests have the same headers.
    headers: { 'X-Requested-With': 'service worker' },
    // Browsers refuse to open a page if its answer came from another address than they asked for.
    redirect: 'error',
    signal,
  });
}

/** Removes all older versions. A newer one, which may just be arriving, comes after this one. */
async function tidyUp(): Promise<void> {
  const versions = await ourCaches();
  await Promise.all(versions.slice(0, versions.indexOf(CACHE)).map(remove));
}

/** Removes a version. */
async function remove(name: string): Promise<void> {
  // If WebKit only gets to know that the whole is to go, it removes the files some time later. If
  // the browser is closed before that, they stay on the disk for good.
  const cache = await caches.open(name);
  await Promise.all((await cache.keys()).map((request) => cache.delete(request)));
  await caches.delete(name);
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
