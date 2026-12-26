import { newId } from './id';
import type { Result } from './result';
import type { ProgressStorage } from './storage';

/**
 * Keeps progress in a database of the browser. Every result is an entry of its own, so that two
 * windows never overwrite what the other one has added.
 */
export class BrowserStorage implements ProgressStorage {
  private askedToKeep = false;

  /** All websites under one address share their databases. Only the name tells them apart. */
  constructor(private readonly name = 'freibauer') {}

  async device(): Promise<string> {
    const request = await this.run('readonly', (transaction) =>
      transaction.objectStore('device').get('id'),
    );
    return request.result;
  }

  async read(): Promise<unknown[]> {
    const request = await this.run('readonly', (transaction) =>
      transaction.objectStore('results').getAll(),
    );
    return request.result;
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
    this.askToKeep();
  }

  /**
   * Asks the browser not to delete anything unless the player does. Some browsers pass the question
   * on to the player. So it comes only when there is something to keep, and not after every puzzle.
   */
  private askToKeep(): void {
    if (this.askedToKeep) return;
    this.askedToKeep = true;
    // Without HTTPS there is nobody to ask.
    navigator.storage?.persist().catch(() => {});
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
