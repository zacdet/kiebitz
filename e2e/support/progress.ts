import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { KeptEntry } from '../../src/game/entry';
import { toFile } from '../../src/progress/file';
import type { Result } from '../../src/progress/result';
import { firstFileWithGames } from '../../src/progress/storage.checks';

/** Saves the progress from its page, as the player does. Returns the name of the file and what is in it. */
export async function save(page: Page): Promise<{ name: string; content: string }> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^(Save as a file|Als Datei sichern)$/ }).click();
  const file = await download;
  return { name: file.suggestedFilename(), content: readFileSync(await file.path(), 'utf8') };
}

/** Reads a file in on the page for progress, as the player does. */
export async function readIn(page: Page, content: string): Promise<void> {
  const pick = await openDialog(page);
  await pick(content);
}

/** Reads a file with these results in, on a device that has none of them yet. */
export async function keep(page: Page, results: Result[], games: KeptEntry[] = []): Promise<void> {
  await page.goto('./#progress');
  await readIn(page, toFile(results, games));
  const counts = {
    'New results': results.length,
    'New or continued games': new Set(games.map(({ game }) => game)).size,
  };
  const said = Object.entries(counts).flatMap(([what, count]) =>
    count > 0 ? [`${what}: ${count}`] : [],
  );
  await expect(page.getByRole('status')).toHaveText(said.join(' '));
}

/** Reads two games in: the first one, "g1", is over, and the second one, "g2", is not. */
export async function readUnfinishedGame(page: Page): Promise<void> {
  await page.goto('./#progress');
  // The last entry says that the second game was abandoned.
  const { entries } = JSON.parse(firstFileWithGames);
  await readIn(page, toFile([], entries.slice(0, -1)));
  await expect(page.getByRole('status')).toHaveText('New or continued games: 2');
}

/** The browser forgets all progress. What is in `localStorage` stays. */
export async function forget(page: Page): Promise<void> {
  await page.evaluate(async (names) => {
    for (const name of names) {
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = resolve;
        request.onerror = request.onblocked = reject;
      });
    }
  }, databases);
}

/** The databases in which a browser keeps progress. */
export const databases = ['freibauer', 'freibauer.games'];

/** Opens the dialog for reading a file in. What it returns picks a file with this content. */
export async function openDialog(page: Page): Promise<(content: string) => Promise<void>> {
  const dialog = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^(Read in a file|Datei einlesen)$/ }).click();
  const chooser = await dialog;
  return (content) =>
    chooser.setFiles({
      name: 'progress.json',
      mimeType: 'application/json',
      buffer: Buffer.from(content),
    });
}

/** From the next page on, the browser gives this answer when it is asked to keep things for good. */
export async function lastingStorage(page: Page, answer: boolean): Promise<void> {
  await page.addInitScript((answer) => {
    const window = globalThis as unknown as { asked: number };
    window.asked = 0;
    StorageManager.prototype.persist = async () => {
      window.asked++;
      if (answer) sessionStorage.setItem('lasting', 'yes');
      return answer;
    };
    // Without being asked, it promises nothing. Its promise outlasts the page.
    StorageManager.prototype.persisted = async () => sessionStorage.getItem('lasting') === 'yes';
  }, answer);
}

/**
 * Runs in the page: the storage is there, but nobody else gets anything until it is released. That
 * goes for the results and the games, or only for one of these.
 */
export async function keepStorageBusy(only: string | void): Promise<{ release: () => void }> {
  let busy = true;
  /** Waits for a database that the app is just creating. Says whether there is one at all. */
  const keep = (name: string) =>
    new Promise<boolean>((done, fail) => {
      const request = indexedDB.open(name);
      request.onerror = fail;
      request.onupgradeneeded = () => {
        // Nobody has asked for it so far, and the app must not find an empty one.
        done(false);
        request.transaction!.abort();
      };
      request.onsuccess = () => {
        const { objectStoreNames: names } = request.result;
        const store = request.result.transaction(names, 'readwrite').objectStore(names[0]!);
        const goOn = () => {
          done(true);
          if (busy) store.count().onsuccess = goOn;
        };
        store.count().onsuccess = goOn;
      };
    });
  // Results and games have a database each. The one for games comes with the first page about them.
  const kept: boolean[] = [];
  for (const name of only ? [only] : ['freibauer', 'freibauer.games']) kept.push(await keep(name));
  if (!kept.includes(true)) throw new Error('There is no storage yet');
  return { release: () => (busy = false) };
}

/** Runs in the page: how many results are kept. */
export function countResults(): Promise<number> {
  return new Promise((done, fail) => {
    const request = indexedDB.open('freibauer');
    request.onerror = fail;
    request.onsuccess = () => {
      const count = request.result.transaction('results').objectStore('results').count();
      count.onsuccess = () => done(count.result);
    };
  });
}

/**
 * Runs in the page: there is no room for anything new until somebody makes some. The rest can still
 * be read.
 */
export function fillStorage(): { makeRoom: () => void } {
  const { add } = IDBObjectStore.prototype;
  IDBObjectStore.prototype.add = () => {
    throw new DOMException('The storage is full', 'QuotaExceededError');
  };
  return { makeRoom: () => (IDBObjectStore.prototype.add = add) };
}

/** Runs in the page: so many times, nobody can read the entries of this kind, or of this game. */
export function failToRead({ which, times = Infinity }: { which: string; times?: number }): void {
  const { getAll } = IDBIndex.prototype;
  IDBIndex.prototype.getAll = function (value, ...rest) {
    if (value === which && times-- > 0) throw new DOMException('It is broken', 'UnknownError');
    return getAll.call(this, value, ...rest);
  };
}

/** Runs in the page: from now on, the browser refuses to keep or to read any progress. */
export function blockStorage(): void {
  IDBFactory.prototype.open = () => {
    throw new DOMException('The storage is blocked', 'SecurityError');
  };
}
