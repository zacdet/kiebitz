import { MediaQuery } from 'svelte/reactivity';

/**
 * Whether the window is as narrow as on a phone, where everything stands below each other. The styles
 * have the same condition, and for the Mac app, `mac/build.ts` changes it in here as well.
 */
export const narrow = new MediaQuery('(width < 35rem)');
