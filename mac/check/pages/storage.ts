// A page for the check only. It checks the storage where it is used: in the window of the Mac app.
import { macApp } from '../../../src/progress/mac-shell';
import { MacStorage } from '../../../src/progress/mac-storage';
import { outcomesOf } from '../../../src/progress/storage.checks';

// This is what the check reads.
Object.assign(window, { outcomes: await outcomesOf((device) => new MacStorage(macApp, device)) });
