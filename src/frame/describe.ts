import type { Tab } from '../page';
import { macApp, type Command } from '../progress/mac-shell';

/** Where these commands lead. They have no button of their own on every page. */
const pages: Partial<Record<Command, string>> = {
  readInGames: '#read-in',
  saveProgress: '#progress',
  readInProgress: '#progress',
};

/** What the Mac app knows already. */
let known = '';

/**
 * Tells the Mac app about the page, now and whenever something changes, until the way out is called.
 * What a player can do is up to the buttons: `data-command` says which command one of them belongs to,
 * and the command is there as long as somebody can see the button and it does something.
 */
export function describePage(header: HTMLElement, name = 'Freibauer', tab?: Tab): () => void {
  const describe = () => {
    const page = { name, tab, commands: commands(), bar: barOf(header) };
    const now = JSON.stringify(page);
    if (now === known) return;
    known = now;
    macApp.describe(page);
  };
  // Pieces that glide change their style all the time, and that never shows or hides a button.
  const changes = new MutationObserver(describe);
  changes.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ['aria-disabled', 'class', 'data-command', 'disabled', 'hidden', 'role'],
  });
  // This moves what is in the bar. If the window does not get to full screen, it keeps its size.
  changes.observe(document.documentElement, { attributeFilter: ['data-window'] });
  addEventListener('resize', describe);
  describe();
  return () => {
    changes.disconnect();
    removeEventListener('resize', describe);
  };
}

/** Everything that somebody could click on now. */
function commands(): Command[] {
  if (isAsking()) return [];
  const buttons = [...document.querySelectorAll<HTMLElement>('[data-command]')].filter(works);
  const names = buttons.map(({ dataset }) => dataset.command as Command);
  return [...new Set([...names, ...(Object.keys(pages) as Command[])])].sort();
}

/**
 * The board asks what a pawn is to become. Nothing else comes before the answer, unless the player
 * looks at an example meanwhile.
 */
const isAsking = () => [...document.querySelectorAll('[role=dialog]')].some(shows);

const works = (button: HTMLElement) =>
  !button.matches(':disabled, [aria-disabled=true]') && shows(button);

const shows = (element: Element) =>
  element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';

function barOf(header: HTMLElement) {
  const { height } = header.getBoundingClientRect();
  const buttons = [...header.querySelectorAll('a, button')]
    .map((button) => button.getBoundingClientRect())
    // In a narrow window, the tabs are at the bottom.
    .filter(({ top }) => top < height)
    .map(({ x, y, width, height }): [number, number, number, number] => [x, y, width, height]);
  return { width: innerWidth, height, buttons };
}

/** Does what the player has chosen in the menu, just as if they had clicked on the button for it. */
export function obey(command: Command): void {
  if (!commands().includes(command)) return;
  const address = pages[command];
  if (address) location.hash = address;
  else
    [...document.querySelectorAll<HTMLElement>(`[data-command=${command}]`)].find(works)!.click();
}
