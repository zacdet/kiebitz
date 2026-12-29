import { readdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { areaByThemes, type Pack } from '../../src/exercise/puzzle';
import type { Area } from '../../src/progress/result';

/** The addresses of packs: the area, and for those from Lichess where their ratings begin. */
export const packs = /\/(tactics|calculation|endgame|strategy)-(?:(\d{4})-)?[\w-]{8}\.json$/;

export type TestPuzzle = Pack['puzzles'][number] & { area: Area };

/** Puzzles from Lichess, rated so that the app shows them in this order: from easy to hard. */
export const inOrder = (puzzles: Omit<TestPuzzle, 'area' | 'rating'>[]): TestPuzzle[] =>
  puzzles.map((puzzle, i) => ({
    ...puzzle,
    area: areaByThemes(puzzle.themes.split(' ')),
    rating: 700 + 200 * i,
  }));

/** Where the ratings of all packs from Lichess begin, like "tactics-0700". */
const names = readdirSync('content/puzzles')
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace('.json', ''));

/**
 * The app gets these puzzles instead of its own, each in the pack where it belongs. What is served
 * is only decided when the app asks for it.
 */
export async function servePacks(page: Page, puzzles: () => TestPuzzle[]): Promise<void> {
  await page.route(packs, (route) =>
    route.fulfill({ json: packAt(route.request().url(), puzzles()) }),
  );
}

/**
 * The same if the service worker answers for all files of the app. What the page asks for does not
 * even get out of the browser then.
 */
export async function replacePacks(page: Page, puzzles: TestPuzzle[]): Promise<void> {
  await page.exposeFunction('packAt', (address: string) =>
    packs.test(address) ? packAt(address, puzzles) : undefined,
  );
  await page.addInitScript(() => {
    const { packAt } = window as unknown as { packAt: (address: string) => Promise<unknown> };
    const get = window.fetch;
    window.fetch = async (...request) => {
      const pack = await packAt(String(request[0]));
      return pack ? Response.json(pack) : get(...request);
    };
  });
}

/**
 * Waits until the app has opened every pack from Lichess since this was called. Before that, it does
 * not know that there is no other puzzle left.
 */
export function allPacksOpened(page: Page): Promise<void> {
  const others = new Set(names);
  return new Promise((done) =>
    page.on('requestfinished', (request) => {
      const [, area, from] = packs.exec(request.url()) ?? [];
      others.delete(`${area}-${from}`);
      if (others.size === 0) done();
    }),
  );
}

/** What the app gets from the address of a pack. */
function packAt(address: string, puzzles: TestPuzzle[]): Pack {
  const [, name, from = '0'] = packs.exec(address)!;
  const area = name as Area;
  const isHere = (puzzle: TestPuzzle) => puzzle.area === area && startOf(puzzle) === Number(from);
  const source = { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' };
  return { source, area, puzzles: puzzles.filter(isHere) };
}

/** Where the ratings of the pack begin in which a puzzle belongs. */
function startOf({ area, rating }: TestPuzzle): number {
  const starts = names
    .filter((name) => name.startsWith(`${area}-`))
    .map((name) => Number(name.split('-')[1]));
  return Math.max(0, ...starts.filter((start) => start <= rating));
}
