import type { Component } from 'svelte';

/** The tabs, each with the address of its first page. They are the same on every page. */
export const tabs = {
  start: '#start',
  practise: '#practice',
  play: '#play',
  analyse: '#analysis',
  profile: '#profile',
} as const;

export type Tab = keyof typeof tabs;

/**
 * Pages by the first part of their addresses, each with the tab that it belongs to. Every folder
 * lists its own in `pages.ts`, and the app takes them from there. A page with a property `part` gets
 * whatever comes after the first slash, as in "#practice/zugzwang". What it is called, and where the
 * way back leads, it says itself, see `frame/PageName.svelte`.
 */
export type Pages = Record<`#${string}`, { tab: Tab; page: Component }>;

/** The addresses of all pages that the player has left since they opened the app, one after the other. */
export const visited: string[] = [];

/** Whether a click has begun on what is there now. */
let isBegun = false;

/** How many pages have begun since the player opened the app. */
let begun = 0;
export const pagesBegun = (): number => begun;

/**
 * Every page begins like this: at its top, wherever the last one was, and with clicks of its own.
 * Whoever puts another page in place of the last one calls it, also when the address stays.
 */
export function beginPage() {
  begun++;
  beginClicks();
  scrollTo(0, 0);
}

/** What scrolls an element: a part of the page that does so on its own, or else the window. */
export function scrollerOf(element: Element): Element {
  const { parentElement: parent } = element;
  // How the root itself scrolls is up to the window.
  if (!parent || /auto|scroll/.test(getComputedStyle(element).overflowY)) return element;
  return scrollerOf(parent);
}

/** A click has brought something else under the mouse. What comes there needs a click of its own. */
export function beginClicks() {
  isBegun = false;
}

/**
 * The second click of a double click may already meet what the first one has brought there, such as
 * the next page. It must not do anything there: neither mark a word nor lead on to yet another page.
 * `App.svelte` passes every click through this before anything else gets to know of it, when it
 * begins and when it is done.
 */
export function ignoreRest(event: MouseEvent) {
  // Clicks in a row are counted from 1. A key that clicks counts as 0.
  if (event.detail < 2) isBegun = true;
  if (isBegun) return;
  event.preventDefault();
  event.stopPropagation();
}
