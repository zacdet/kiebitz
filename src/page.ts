import type { Component } from 'svelte';

/**
 * Pages by the first part of their addresses. Every folder with a page has such a list in
 * `pages.ts`, and the app takes all of them from there. A page gets whatever comes after a slash, as
 * in "#practice/zugzwang", if it has a property `part`.
 */
export type Pages = Record<`#${string}`, Component>;

/** Whether a click has begun on the page that is there now. */
let isBegun = false;

/**
 * Every page begins like this: at its top, wherever the last one was, and with clicks of its own.
 * Whoever puts another page in place of the last one calls it, also when the address stays.
 */
export function beginPage() {
  isBegun = false;
  scrollTo(0, 0);
}

/**
 * The second click of a double click may already meet the next page. It must not do anything there:
 * neither mark a word nor lead on to yet another page. `App.svelte` passes every click through this
 * before anything else gets to know of it, when it begins and when it is done.
 */
export function ignoreRest(event: MouseEvent) {
  // Clicks in a row are counted from 1. A key that clicks counts as 0.
  if (event.detail < 2) isBegun = true;
  if (isBegun) return;
  event.preventDefault();
  event.stopPropagation();
}
