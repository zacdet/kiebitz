import type { Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Pack } from '../../src/exercise/puzzle';
import { ScreenBoard } from './board';

/**
 * Puzzles in which White mates with the rook on a8, because pawns block the king in. In those that
 * measure, Black moves another pawn first, always by one square: on its way across two, it would
 * look like another of these puzzles. On strategy it is White's turn, as in the real ones.
 */
const measured = ['b', 'c', 'd', 'e'].flatMap((file, i) =>
  ['5PPP', '5PP1', '5P1P', '6PP'].map((pawns, j) => ({
    id: `measured-${4 * i + j}`,
    fen: `6k1/${pawnOn(file)}/8/8/8/8/${pawns}/R5K1 b - - 0 1`,
    moves: `${file}7${file}6 a1a8`,
    rating: 1400,
    deviation: 80,
    themes: ['fork short', 'mate long', 'endgame short'][(4 * i + j) % 3]!,
  })),
);
const strategy = ['b', 'c', 'd', 'e'].map((file, i) => ({
  id: `strategy-${i}`,
  fen: `6k1/${pawnOn(file)}/8/8/8/8/4PPP1/R5K1 w - - 0 1`,
  moves: 'a1a8',
  rating: 1350,
  deviation: 80,
  themes: 'space',
}));

export const isStrategy = (id: string) => id.startsWith('strategy');

/** The seventh rank: the pawns in front of the king, and one more on this file. */
function pawnOn(file: string): string {
  const before = 'abcdefgh'.indexOf(file);
  return `${before}p${4 - before || ''}ppp`;
}

/** What is on the board when it is the player's turn. */
const positions = new Map(
  [...measured, ...strategy].map(({ id, fen, moves }) => {
    const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    for (const move of moves.split(' ').slice(0, -1)) position.play(parseUci(move)!);
    return [makeBoardFen(position.board), id];
  }),
);

/**
 * The app gets to load the puzzles from above, or only the first of them, and a clock of its own.
 * Whoever changes the count decides what it loads from then on.
 */
export async function servePuzzles(page: Page, count = { measured: 16, strategy: 4 }) {
  const source = { name: 'Test', url: 'https://example.org', license: 'CC0-1.0', sha256: '' };
  const packs: Record<string, () => Pack> = {
    lichess: () => ({ source, puzzles: measured.slice(0, count.measured) }),
    strategy: () => ({ source, area: 'strategy', puzzles: strategy.slice(0, count.strategy) }),
  };
  for (const [name, pack] of Object.entries(packs)) {
    await page.route(`**/${name}-*.json`, (route) => route.fulfill({ json: pack() }));
  }
  await page.clock.install();
}

/** Solves the puzzle on the board or fails, once it is the player's turn. Says which one it was. */
export async function answer(page: Page, solves: (id: string) => boolean): Promise<string> {
  const board = new ScreenBoard(page);
  // That is how long the opponent takes for the first move.
  await page.clock.fastForward(600);
  const id = positions.get(await board.showsOneOf([...positions.keys()]))!;
  await board.drag('a1', solves(id) ? 'a8' : 'a7');
  return id;
}
