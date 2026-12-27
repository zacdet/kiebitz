import type { Page } from '@playwright/test';
import { areaByThemes } from '../../src/exercise/puzzle';
import { ScreenBoard } from './board';
import { servePacks } from './packs';

/** Puzzles from Lichess, so that the tests know what to play. */
const known = {
  /** Black wins the queen with a fork. */
  fork: {
    id: 'y0Utw',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2 e2g3',
    deviation: 86,
    themes: 'advantage fork middlegame short',
  },
  /** White mates at once: with the queen on c5, or on a3. */
  twoMates: {
    id: 'Xkq44',
    fen: '7r/1pRk1pb1/pP1P4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1 b - - 2 32',
    moves: 'd7d6 e3c5',
    deviation: 84,
    themes: 'mate mateIn1 middlegame oneMove triangleMate',
  },
  /** Black gives up a rook, and the queen that takes it no longer covers the rook on c2. */
  deflection: {
    id: '18yBn',
    fen: '8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2Q1P/r4BK1 w - - 9 37',
    moves: 'g1g2 a1f1 f2f1 d3c2',
    deviation: 76,
    themes: 'advantage deflection endgame short',
  },
  /** White mates at once, with the rook on h7. */
  endgame: {
    id: '5SYDu',
    fen: '6k1/1R6/5N2/p7/1p2P3/2p2K2/3q4/8 b - - 1 55',
    moves: 'g8h8 b7h7',
    deviation: 94,
    themes: 'arabianMate endgame mate mateIn1 oneMove',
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
  return openAt(page, './#puzzle', ...names);
}

/** The same on another page. */
export async function openAt(
  page: Page,
  address: string,
  ...names: [keyof typeof known, ...(keyof typeof known)[]]
): Promise<ScreenBoard> {
  const puzzles = names.map((name, i) => ({
    ...known[name],
    area: areaByThemes(known[name].themes.split(' ')),
    // From easy to hard is the order in which the app shows them.
    rating: 700 + 200 * i,
  }));
  await servePacks(page, () => puzzles);
  await page.clock.install();
  await page.goto(address);
  const board = new ScreenBoard(page);
  board.bottom = known[names[0]].fen.includes(' w ') ? 'black' : 'white';
  return board;
}
