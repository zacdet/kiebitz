import type { KeptEntry } from '../game/entry';
import { newId } from './id';
import type { Result } from './result';
import type { GameStorage, Ids, Kept, ProgressStorage, Which } from './storage';
import { isWithinWeek, startWeek } from './week';

/** When the browser was last asked to keep everything. */
const ASKED = 'freibauer.asked';

/**
 * Keeps progress in two databases of the browser. Every result and every entry of a game is apart
 * from the others, so that two windows never overwrite what the other one has added.
 */
export class BrowserStorage implements ProgressStorage {
  private readonly database: Database;
  readonly games: GameStorage;

  /** All websites under one address share their databases. Only the name tells them apart. */
  constructor(name = 'freibauer') {
    this.database = new Database(name, (database) => {
      database.createObjectStore('results', { keyPath: 'id' });
      database.createObjectStore('device').add(newId(), 'id');
    });
    this.games = new BrowserGames(`${name}.games`);
  }

  async device(): Promise<string> {
    // This does not wait for anybody who is busy with the results.
    const request = await this.database.run('device', 'readonly', (store) => store.get('id'));
    return request.result;
  }

  async read(known: Ids = new Set()): Promise<Kept[]> {
    const requests = await this.database.run('results', 'readonly', (store) => {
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

  add(results: readonly Result[]): Promise<void> {
    return addTo(this.database, 'results', results);
  }
}

/**
 * The games have a database of their own. A new version of the other one would shut out every window
 * in which an older version of the app is still open.
 */
class BrowserGames implements GameStorage {
  private readonly database: Database;

  constructor(name: string) {
    this.database = new Database(name, (database) => {
      const entries = database.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('game', 'game');
      entries.createIndex('kind', 'kind');
    });
  }

  async read({ field, values }: Which): Promise<Kept[]> {
    const requests = await this.database.run('entries', 'readonly', (store) =>
      values.map((value) => store.index(field).getAll(value)),
    );
    return requests.flatMap(({ result }) => result);
  }

  async *all(): AsyncGenerator<Kept[]> {
    const request = await this.database.run('entries', 'readonly', (store) => store.getAll());
    // At once, because a browser has more room than the Mac app allows itself.
    yield request.result;
  }

  async ids(): Promise<Ids> {
    const request = await this.database.run('entries', 'readonly', (store) => store.getAllKeys());
    return new Set(request.result as string[]);
  }

  add(entries: readonly KeptEntry[]): Promise<void> {
    return addTo(this.database, 'entries', entries);
  }
}

/** Adds everything that is not there yet. */
async function addTo(database: Database, store: string, all: readonly Kept[]): Promise<void> {
  await database.run(store, 'readwrite', (store) => {
    for (const one of all) {
      const request = store.add(one);
      request.onerror = (event) => {
        // It is there already. That is fine, and no reason to give up on the others.
        if (request.error?.name === 'ConstraintError') event.preventDefault();
      };
    }
  });
  if (all.length > 0) void askToKeep();
}

/** A database of the browser. When it is used for the first time, `create` says what is in it. */
class Database {
  constructor(
    private readonly name: string,
    private readonly create: (database: IDBDatabase) => void,
  ) {}

  /** Does something in one go. Nothing counts before all of it is written. */
  async run<T>(
    name: string,
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => T,
  ): Promise<T> {
    const database = await this.open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(name, mode);
        transaction.onabort = () => reject(transaction.error);
        try {
          const result = work(transaction.objectStore(name));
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
      request.onupgradeneeded = () => this.create(request.result);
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
    // Everything is written, whatever becomes of the question.
  }
}
