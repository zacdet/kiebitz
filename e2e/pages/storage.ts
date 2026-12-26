// A page for tests only. It checks the storage where it is used: in a browser.
import { BrowserStorage } from '../../src/progress/browser-storage';
import { checks } from '../../src/progress/storage.checks';

const outcomes: Record<string, string> = {};
for (const [name, check] of Object.entries(checks)) {
  try {
    await check((device) => new BrowserStorage(`${name}, ${device}`));
    outcomes[name] = 'passed';
  } catch (error) {
    outcomes[name] = String(error);
  }
}

// This is what the tests read.
Object.assign(window, { outcomes });
