import { progress } from '../progress';
import { PastBlunders } from './past-blunders';

/** The blunders of whoever uses the app. All pages share it, so no game is looked through twice. */
export const pastBlunders = new PastBlunders(progress.games);
