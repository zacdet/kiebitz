import type { Page } from '@playwright/test';
import type { Pack } from '../../src/exercise/puzzle';
import { ScreenBoard } from './board';

/** Puzzles from Lichess, so that the tests know what to play. */
const known = {
  /** Black wins the queen with a fork. */
  fork: {
    id: 'y0Utw',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2 e2g3',
  },
  /** White mates at once: with the queen on c5, or on a3. */
  twoMates: {
    id: 'Xkq44',
    fen: '7r/1pRk1pb1/pP1P4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1 b - - 2 32',
    moves: 'd7d6 e3c5',
  },
};

/**
 * Opens the page for puzzles with only these, at the first of them. Tests can turn its clock
 * forward. With that clock WebKit also draws twice as often, so that slow computers keep up.
 */
export async function openPuzzle(
  page: Page,
  ...names: [keyof typeof known, ...(keyof typeof known)[]]
): Promise<ScreenBoard> {
  const puzzles = names.map((name, i) => ({
    ...known[name],
    // From easy to hard is the order in which the app shows them.
    rating: 700 + 200 * i,
    deviation: 80,
    themes: 'short',
  }));
  const source = { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' };
  await page.route('**/lichess-*.json', (route) =>
    route.fulfill({ json: { source, puzzles } satisfies Pack }),
  );
  await page.clock.install();
  await page.goto('./#puzzle');
  const board = new ScreenBoard(page);
  board.bottom = known[names[0]].fen.includes(' w ') ? 'black' : 'white';
  return board;
}
