import { newId } from './id';
import type { Result } from './result';
import type { Entry, Ids, ProgressStorage } from './storage';
import { isWithinWeek, startWeek } from './week';

/** When the browser was last asked to keep everything. */
const ASKED = 'freibauer.asked';

/**
 * Keeps progress in a database of the browser. Every result is an entry of its own, so that two
 * windows never overwrite what the other one has added.
 */
export class BrowserStorage implements ProgressStorage {
  /** All websites under one address share their databases. Only the name tells them apart. */
  constructor(private readonly name = 'freibauer') {}

  async device(): Promise<string> {
    const request = await this.run('readonly', (transaction) =>
      transaction.objectStore('device').get('id'),
    );
    return request.result;
  }

  async read(known: Ids = new Set()): Promise<Entry[]> {
    const requests = await this.run('readonly', (transaction) => {
      const store = transaction.objectStore('results');
      if (known.size === 0) return [store.getAll()];
      // The ids alone take a fraction of the time.
      const ids = store.getAllKeys();
      const requests: IDBRequest[] = [];
      ids.onsuccess = () => {
        const missing = (ids.result as string[]).filter((id) => !known.has(id));
        // One by one is only faster up to a point: half of all in Chromium, a fifteenth in WebKit.
        // A third is slow in neither of them.
        if (missing.length > ids.result.length / 3) requests.push(store.getAll());
        else for (const id of missing) requests.push(store.get(id));
      };
      return requests;
    });
    return requests.flatMap(({ result }) => result);
  }

  async add(results: readonly Result[]): Promise<void> {
    await this.run('readwrite', (transaction) => {
      for (const result of results) {
        const request = transaction.objectStore('results').add(result);
        request.onerror = (event) => {
          // It is there already. That is fine, and no reason to give up on the others.
          if (request.error?.name === 'ConstraintError') event.preventDefault();
        };
      }
    });
    if (results.length > 0) void askToKeep();
  }

  /** Does something in one go. Nothing counts before all of it is written. */
  private async run<T>(
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => T,
  ): Promise<T> {
    const database = await this.open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(['results', 'device'], mode);
        transaction.onabort = () => reject(transaction.error);
        try {
          const result = work(transaction);
          transaction.oncomplete = () => resolve(result);
        } catch (error) {
          transaction.abort();
          throw error;
        }
      });
    } finally {
      database.close();
    }
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('results', { keyPath: 'id' });
        request.result.createObjectStore('device').add(newId(), 'id');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}

/**
 * Asks the browser not to delete anything unless the player does. Some browsers pass the question on
 * to the player. So it comes only when there is something to keep, and once a week at most.
 */
async function askToKeep(): Promise<void> {
  try {
    // Without HTTPS there is nobody to ask.
    if (!navigator.storage || isWithinWeek(ASKED)) return;
    startWeek(ASKED);
    await navigator.storage.persist();
  } catch {
    // The results are written, whatever becomes of the question.
  }
}
