import type { Page } from '@playwright/test';

/** The addresses of the files that the engine consists of. */
export const engineFiles = /\/stockfish-[^/]*\.(js|wasm)(#|$)/;

/** The engine does not start. For the player, everything is as if there were none. */
export const blockEngine = (page: Page) => page.route(engineFiles, (route) => route.abort());

/** Something that the engine finds as well, but only when `tellLater` says so. */
export const later = (finding: string) => ({ later: finding });
export const tellLater = (page: Page) =>
  page.evaluate(() => new BroadcastChannel('later').postMessage(''));

/**
 * Something else answers in place of the engine, at once and on every computer the same: its first
 * search finds the first of these, and so on. After that a search goes on until it is stopped.
 * Returns what the app tells it from then on.
 */
export async function replaceEngine(
  page: Page,
  ...findings: (string | ReturnType<typeof later>)[]
) {
  const body = `
    const findings = ${JSON.stringify(findings)};
    const told = new BroadcastChannel('told');
    const later = new BroadcastChannel('later');
    const tell = (finding) => {
      later.onmessage = null;
      if (finding) postMessage('info depth 1 ' + finding);
      postMessage('bestmove');
    };
    onmessage = ({ data }) => {
      told.postMessage(data);
      const finding = data.startsWith('go') && findings.shift();
      if (finding?.later) later.onmessage = () => tell(finding.later);
      else if (finding || data === 'stop') tell(finding);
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
    Worker.prototype.postMessage = function (this: Worker, command: string) {
      postMessage.call(this, command);
      if (!command.startsWith('go')) return;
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
