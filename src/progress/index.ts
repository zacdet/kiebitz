import { isWebsite } from '../platform';
import { commit } from '../version';
import { choose, download } from './browser-dialogs';
import { BrowserStorage } from './browser-storage';
import type { Dialogs } from './dialogs';
import { KnownBlunders } from './known-blunders';
import { macApp } from './mac-shell';
import { MacStorage } from './mac-storage';
import { Progress } from './progress';

const knownBlunders = new KnownBlunders(commit, () => localStorage);

/** The dialogs for files, as this form of the app has them. */
export const dialogs: Dialogs = { choose, save: isWebsite ? download : macApp.save };

/** The progress of whoever uses the app, kept where this form of the app keeps it. */
export const progress = isWebsite
  ? new Progress(new BrowserStorage(), dialogs, knownBlunders)
  : new Progress(new MacStorage(macApp), dialogs, knownBlunders, macApp.rest);

if (!isWebsite) {
  window.beforeQuit = async () => {
    await progress.catchUp();
    return !progress.notKept;
  };
}
