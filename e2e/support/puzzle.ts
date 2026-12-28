import type { Page } from '@playwright/test';
import { ScreenBoard } from './board';
import { blockEngine } from './engine';
import { inOrder, servePacks } from './packs';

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
  /** White's king steps aside. Only two moves later the bishop pins the queen. */
  laterPin: {
    id: 'Fjwg7',
    fen: '3r4/p1p2k2/b1p2pRQ/1p6/1P1qN3/5BK1/P1P4P/3r4 b - - 5 30',
    moves: 'd4g1 g3f4 g1g6 f3h5 g6h5 h6h5',
    deviation: 77,
    themes: 'advantage defensiveMove fork long middlegame pin sacrifice',
  },
};

/**
 * What the engine finds after the knight of the fork went to h5, then before it all, and once more
 * after the knight went there.
 */
export const afterKnight = [
  'score cp 518 nodes 1 pv g3g4 b5c4 b3c4 f6f7 h3h4 e8f8 g1h1 g7h7',
  'score cp 439 nodes 1 pv f1e1 d6d5',
  'score cp 523 nodes 1 pv g3g4 b5c4 b3c4 e8f8',
];

/**
 * Opens the page for puzzles with only these, at the first of them, and without the engine. Tests
 * can turn its clock forward. With that clock WebKit also draws twice as often, so that slow
 * computers keep up.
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
  await servePacks(page, () => inOrder(names.map((name) => known[name])));
  await blockEngine(page);
  await page.clock.install();
  await page.goto(address);
  const board = new ScreenBoard(page);
  board.bottom = known[names[0]].fen.includes(' w ') ? 'black' : 'white';
  return board;
}

/** The player has searched long enough. The button is there from the first wrong move on. */
export const reveal = (page: Page) =>
  page.getByRole('button', { name: /^(Show solution|Lösung zeigen)$/ }).click();

/** Lets a wrong move stay for as long as it always does, and then the clock stands still. */
export const stopAfterWrongMove = async (page: Page) =>
  page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
