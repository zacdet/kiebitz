// A page for tests only. It checks the storage where it is used: in a browser.
import { BrowserStorage } from '../../src/progress/browser-storage';
import { outcomesOf } from '../../src/progress/storage.checks';

// This is what the tests read.
Object.assign(window, { outcomes: await outcomesOf((device) => new BrowserStorage(device)) });
