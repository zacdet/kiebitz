// A page for the check only. It checks the storage where it is used: in the window of the Mac app.
import { macApp } from '../../../src/progress/mac-shell';
import { MacStorage } from '../../../src/progress/mac-storage';
import { checks } from '../../../src/progress/storage.checks';

const outcomes: Record<string, string> = {};
for (const [name, check] of Object.entries(checks)) {
  try {
    await check((device) => new MacStorage(macApp, `${name}, ${device}`));
    outcomes[name] = 'passed';
  } catch (error) {
    outcomes[name] = String(error);
  }
}

// This is what the check reads.
Object.assign(window, { outcomes });
