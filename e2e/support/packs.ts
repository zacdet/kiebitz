import { readdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Pack } from '../../src/exercise/puzzle';
import type { Area } from '../../src/progress/result';

/** The addresses of packs: the area, and for those from Lichess where their ratings begin. */
export const packs = /\/(tactics|calculation|endgame|strategy)-(?:(\d{4})-)?[\w-]{8}\.json$/;

export type TestPuzzle = Pack['puzzles'][number] & { area: Area };

/** Where the ratings of all packs from Lichess begin, like "tactics-0700". */
const names = readdirSync('content/puzzles')
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace('.json', ''));

/**
 * The app gets these puzzles instead of its own, each in the pack where it belongs. What is served
 * is only decided when the app asks for it.
 */
export async function servePacks(page: Page, puzzles: () => TestPuzzle[]): Promise<void> {
  const source = { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' };
  await page.route(packs, (route) => {
    const [, name, from = '0'] = packs.exec(route.request().url())!;
    const area = name as Area;
    const isHere = (puzzle: TestPuzzle) => puzzle.area === area && startOf(puzzle) === Number(from);
    const json: Pack = { source, area, puzzles: puzzles().filter(isHere) };
    return route.fulfill({ json });
  });
}

/** Where the ratings of the pack begin in which a puzzle belongs. */
function startOf({ area, rating }: TestPuzzle): number {
  const starts = names
    .filter((name) => name.startsWith(`${area}-`))
    .map((name) => Number(name.split('-')[1]));
  return Math.max(0, ...starts.filter((start) => start <= rating));
}
