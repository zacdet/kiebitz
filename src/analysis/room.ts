import { MediaQuery } from 'svelte/reactivity';

/**
 * Here, `BoardAndList` has the list at the right of the board, and it is as high as that. The same
 * condition stands there. */
const beside = new MediaQuery('(width >= 41rem) and (min-aspect-ratio: 101/100)');
/**
 * Here, the list and the tools stand side by side below the board, and they are wide enough for three
 * lines of each. With a finger, those would be too high.
 */
const below = new MediaQuery(
  '(width >= 44rem) and (height >= 56rem) and (max-aspect-ratio: 1/1) and (not (pointer: coarse))',
);

/** How much room there is for what stands around the board. */
export const room = {
  /** Enough for everything to have its name */
  get isLarge() {
    return beside.current;
  },
  /** At least enough for the best moves to stand below each other */
  get isMedium() {
    return beside.current || below.current;
  },
};
