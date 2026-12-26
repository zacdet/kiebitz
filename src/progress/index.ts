import { BrowserDialogs } from './browser-dialogs';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';

/** The progress of whoever uses the app, kept where this form of the app keeps it. */
export const progress = new Progress(new BrowserStorage(), new BrowserDialogs());
