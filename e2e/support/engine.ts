import type { Page } from '@playwright/test';
import { GLANCE } from '../../src/blunder/examine';

/** The addresses of the files that the engine consists of. */
export const engineFiles = /\/stockfish-[^/]*\.(js|wasm)(#|$)/;

/** The engine does not start. For the player, everything is as if there were none. */
export const blockEngine = (page: Page) => page.route(engineFiles, (route) => route.abort());

/**
 * What it finds in one search, such as "score cp 35 nodes 1 pv e2e4 e7e5". If it looks for several
 * moves, there is one of these for each of them.
 */
type Found = string | string[];

/** Something that the engine finds as well, but only when `tellLater` says so. */
export const later = (found: Found) => ({ later: found });
export const tellLater = (page: Page) =>
  page.evaluate(() => new BroadcastChannel('later').postMessage(''));

/**
 * What it finds in these positions, however often the app looks at them. They are written like after
 * "position fen" in UCI. Only a search that is not about how an opponent plays counts here: those go
 * down to a certain depth.
 */
export const knows = (positions: Record<string, Found | ReturnType<typeof later>>) => ({
  knows: positions,
});

/**
 * Something else answers in place of the engine, at once and on every computer the same: its first
 * search finds the first of these, and so on. After that a search goes on until it is stopped, and
 * so does one for which there is nothing here. The first look at a move in a game never takes any of
 * them away: only `knows` can say what it finds. The list of games unloads the engine, and the review
 * of a game has it start anew. Then it begins with the first of these again. Returns what the app
 * tells it from then on.
 */
export async function replaceEngine(
  page: Page,
  ...findings: (Found | ReturnType<typeof later> | ReturnType<typeof knows> | undefined)[]
) {
  const isKnown = (one: (typeof findings)[number]) =>
    typeof one === 'object' && 'knows' in one ? [one.knows] : [];
  const body = `
    const findings = ${JSON.stringify(findings.filter((one) => !isKnown(one).length))};
    const known = ${JSON.stringify(Object.assign({}, ...findings.flatMap(isKnown)))};
    let position = '';
    let count = 1;
    let isSearching = false;
    // The analysis board asks for as few positions at first, but for more than one move.
    const isGlance = (command) => command === 'go nodes ${GLANCE}' && count === 1;
    const next = (command) => {
      if (command.startsWith('go nodes') && known[position]) return known[position];
      return isGlance(command) ? undefined : findings.shift();
    };
    const told = new BroadcastChannel('told');
    const later = new BroadcastChannel('later');
    const tell = (found) => {
      isSearching = false;
      later.onmessage = null;
      for (const [i, one] of [found].flat().entries()) {
        if (one) postMessage('info depth 1 multipv ' + (i + 1) + ' ' + one);
      }
      postMessage('bestmove');
    };
    onmessage = ({ data }) => {
      told.postMessage(data);
      if (data.startsWith('setoption name MultiPV')) count = Number(data.split(' ').at(-1));
      if (data.startsWith('position fen ')) position = data.slice(13);
      // Like the real one, it says nothing if there is nothing to stop.
      if (data === 'stop' && isSearching) tell();
      if (!data.startsWith('go')) return;
      isSearching = true;
      // At a single position, nobody can find anything. The app only wants to have it loaded.
      if (data === 'go nodes 1') return tell();
      const found = next(data);
      if (found?.later) later.onmessage = () => tell(found.later);
      else if (found) tell(found);
    };
  `;
  await page.unroute(engineFiles);
  await page.route(engineFiles, (route) => route.fulfill({ contentType: 'text/javascript', body }));
  const told = await page.evaluateHandle(() => {
    const told: string[] = [];
    new BroadcastChannel('told').onmessage = ({ data }) => told.push(data);
    return told;
  });
  return () => told.jsonValue();
}

/** Returns whether the engine still looks for something. Only what it is asked from now on counts. */
export async function watchEngine(page: Page): Promise<() => Promise<boolean>> {
  const searches = await page.evaluateHandle(() => {
    const searches = { running: 0 };
    const { postMessage } = Worker.prototype;
    Worker.prototype.postMessage = function (this: Worker, command: unknown) {
      postMessage.call(this, command);
      // The app has other workers as well.
      if (typeof command !== 'string' || !command.startsWith('go')) return;
      searches.running++;
      const hear = ({ data }: MessageEvent<string>) => {
        if (!data.startsWith('bestmove')) return;
        searches.running--;
        this.removeEventListener('message', hear);
      };
      this.addEventListener('message', hear);
    };
    return searches;
  });
  return () => searches.evaluate(({ running }) => running > 0);
}
