import { expect, type Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { areaByThemes } from '../../src/exercise/puzzle';
import { playedAt } from '../../src/home/played.test-support';
import type { Exercise } from '../../src/practice/exercises';
import { toFile } from '../../src/progress/file';
import { ScreenBoard } from './board';
import { skipDemo } from './demo';
import { blockEngine } from './engine';
import { servePacks, type TestPuzzle } from './packs';
import { readIn } from './progress';

/**
 * Puzzles in which White mates with the rook on a8, because pawns block the king in. In those that
 * measure, Black moves another pawn first, always by one square: on its way across two, it would
 * look like another of these puzzles. On strategy it is White's turn, as in the real ones.
 */
const measured = ['5PPP', '5PP1', '5P1P', '6PP', '5P2', '6P1'].flatMap((pawns, i) =>
  ['b', 'c', 'd', 'e'].map((file, j): TestPuzzle => {
    const themes = ['fork short', 'mate long', 'endgame short'][(4 * i + j) % 3]!;
    return {
      id: `measured-${4 * i + j}`,
      fen: `6k1/${pawnOn(file)}/8/8/8/8/${pawns}/R5K1 b - - 0 1`,
      moves: `${file}7${file}6 a1a8`,
      rating: 1400,
      deviation: 80,
      themes,
      area: areaByThemes(themes.split(' ')),
    };
  }),
);
const strategy = ['b', 'c', 'd', 'e'].map((file, i): TestPuzzle => ({
  id: `strategy-${i}`,
  fen: `6k1/${pawnOn(file)}/8/8/8/8/4PPP1/R5K1 w - - 0 1`,
  moves: 'a1a8',
  rating: 1350,
  deviation: 80,
  // The first one says most.
  themes: 'space kingSafety',
  area: 'strategy',
}));

export const isStrategy = (id: string) => id.startsWith('strategy');

/** The seventh rank: the pawns in front of the king, and one more on this file. */
function pawnOn(file: string): string {
  const before = 'abcdefgh'.indexOf(file);
  return `${before}p${4 - before || ''}ppp`;
}

/** What the engine finds after the rook went to a7 instead of a8, and then before it all. */
export const afterRook = [
  'score cp -600 nodes 1 pv g8f8 g1f1',
  'score cp -600 nodes 1 pv g8f8 g1f1',
];

/** As many as the placement test needs, and some more. */
export const forTheTest = { measured: measured.length, strategy: 0 };

/** What is on the board when it is the player's turn. */
const positions = new Map(
  [...measured, ...strategy].map(({ id, fen, moves }) => {
    const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    for (const move of moves.split(' ').slice(0, -1)) position.play(parseUci(move)!);
    return [makeBoardFen(position.board), id];
  }),
);

/** The same the other way round. */
export const positionOf = (id: string) => [...positions].find(([, other]) => other === id)![0];

/**
 * The app gets to load the puzzles from above, or only the first of them, and a clock of its own,
 * but no engine. Whoever changes the count decides what it loads from then on. Those that measure
 * are all equally hard, or as hard as it says.
 */
export async function servePuzzles(
  page: Page,
  count = { measured: 16, strategy: 4 },
  ratingOf?: (index: number) => number,
) {
  await servePacks(page, () => [
    ...measured
      .slice(0, count.measured)
      .map((puzzle, i) => ({ ...puzzle, rating: ratingOf?.(i) ?? puzzle.rating })),
    ...strategy.slice(0, count.strategy),
  ]);
  await blockEngine(page);
  await page.clock.install();
}

/** The same, but all of them belong to this exercise, whatever it is about. */
export async function servePuzzlesFor(page: Page, { area, themes }: Exercise) {
  const puzzles = (area === 'strategy' ? strategy : measured).map((puzzle) => ({
    ...puzzle,
    // The opening has no puzzles of its own.
    area: area === 'opening' ? ('tactics' as const) : area,
    themes: themes?.[0] ?? puzzle.themes,
  }));
  await servePacks(page, () => puzzles);
  await blockEngine(page);
  await page.clock.install();
}

/**
 * Goes to the outcome of a round that had so many puzzles, on the page for such rounds. Its results
 * have to be there already.
 */
export async function openOutcome(
  page: Page,
  over: { round: string; count: number },
  address = '#mixed',
) {
  await page.goto(`./${address}`);
  // This is how the page remembers which round is over.
  await page.evaluate((over) => history.replaceState(over, ''), over);
  await page.reload();
}

/** All kinds of pages with puzzles. */
export const puzzlePages = [
  '#mixed',
  '#practice/mistakes',
  '#practice/noHint',
  '#puzzle',
  '#test',
] as const;

/** The first of the puzzles that measure were missed some days ago, so they are due again. */
async function missSome(page: Page): Promise<void> {
  const before = { kind: 'mixed', round: 'before' } as const;
  const missed = playedAt(Date.now() - 5 * 24 * 60 * 60_000, before, {
    // In this order, those from above belong to these areas.
    tactics: [0, 1],
    calculation: [0, 1],
    endgame: [0, 1],
  });
  await page.goto('./#progress');
  await readIn(
    page,
    toFile(missed.map((one, i) => ({ ...one, puzzle: { ...one.puzzle, id: `measured-${i}` } }))),
  );
  await expect(page.getByRole('status')).toHaveText(/: 3$/);
}

/** Opens one of them and goes on to the first puzzle. */
export async function openFirstPuzzle(
  page: Page,
  address: (typeof puzzlePages)[number],
): Promise<void> {
  if (address === '#practice/mistakes') await missSome(page);
  await page.goto(`./${address}`);
  if (address === '#practice/noHint') await skipDemo(page);
  if (address === '#test') {
    await page.getByRole('button', { name: /^(I don’t know|Weiß nicht)$/ }).click();
  }
  await currentPuzzle(page);
}

/** Waits until it is the player's turn, and says which puzzle is on the board. */
export async function currentPuzzle(page: Page): Promise<string> {
  // That is how long the opponent takes for the first move.
  await page.clock.fastForward(600);
  return positions.get(await new ScreenBoard(page).showsOneOf(positions))!;
}

/** Solves the puzzle on the board or fails, once it is the player's turn. Says which one it was. */
export async function answer(page: Page, solves: (id: string) => boolean): Promise<string> {
  const id = await currentPuzzle(page);
  await new ScreenBoard(page).drag('a1', solves(id) ? 'a8' : 'a7');
  return id;
}

/** Solves the next puzzles or fails, and goes on each time. */
export async function play(page: Page, solves: boolean[]): Promise<void> {
  for (const solved of solves) {
    await answer(page, () => solved);
    await page.getByRole('button', { name: /Next puzzle|Outcome/ }).click();
  }
}

/** Checks the title and everything the page says about the player when a round is over. */
export async function showsOutcome(
  page: Page,
  { title, ...ratings }: Record<string, string>,
): Promise<void> {
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(title!);
  await expect(page.getByRole('term')).toHaveText(Object.keys(ratings));
  await expect(page.getByRole('definition')).toHaveText(Object.values(ratings));
}
