import { isWebsite } from '../platform';
import { choose, download } from './browser-dialogs';
import { BrowserStorage } from './browser-storage';
import { macApp } from './mac-shell';
import { MacStorage } from './mac-storage';
import { Progress } from './progress';

/** The progress of whoever uses the app, kept where this form of the app keeps it. */
export const progress = isWebsite
  ? new Progress(new BrowserStorage(), { choose, save: download })
  : new Progress(new MacStorage(macApp), { choose, save: macApp.save }, macApp.rest);

if (!isWebsite) {
  window.beforeQuit = async () => {
    await progress.catchUp();
    return !progress.notKept;
  };
}
