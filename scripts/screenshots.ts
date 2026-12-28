/**
 * Draws the pictures that test how well the app reads a board from a screenshot:
 *
 *     pnpm screenshots first
 *     pnpm screenshots second
 *
 * The first half is for getting it right: the limits were set with it. The second half was drawn
 * once nothing changed any more, and some of its pieces the recogniser has never seen. So only this
 * half tells how good it is. Whoever changes the recogniser because of a picture in there has to
 * draw another half, with another seed and with pieces that are new again.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { puzzles } from '../content/packs.test-support';
import { writeDown } from '../src/analysis/notation';
import type { Screenshot } from '../src/image/screenshots.test-support';
import { randomNumbers } from '../src/rating/simulated-player';
import { play } from '../src/why/play.test-support';
import { readPng, writePng } from './png';
import {
  barePage,
  boardHtml,
  otherPages,
  phonePage,
  screenPage,
  sitePage,
  twoBoardsPage,
  type BoardLook,
  type Look,
} from './screenshots/page';
import { pieceNames, pieceSets, type PieceSet } from './screenshots/piece-sets';
import { sourceFile } from './source-file';

const half = process.argv[3];
if (half !== 'first' && half !== 'second') throw new Error('Which half: first or second?');
const folder = join(import.meta.dirname, '../src/image/screenshots');

/** Every kind comes this often in each half. */
const EACH = 7;
const kinds = ['light', 'dark', 'screen', 'phone', 'last-move', 'arrows', 'cropped', 'black'];

const random = randomNumbers(half === 'first' ? 77 : 79);
const between = (from: number, to: number) => from + (to - from) * random();
const whole = (from: number, to: number) => Math.floor(between(from, to + 1));
const oneOf = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const chance = (share: number) => random() < share;

/** Light and dark squares as they are common, and some that are not. */
const squareColours = [
  ['#f0d9b5', '#b58863'],
  ['#ebecd0', '#739552'],
  ['#dee3e6', '#8ca2ad'],
  ['#eae9d2', '#4b7399'],
  ['#efe6fa', '#8877b7'],
  ['#e9e4d8', '#9c8a72'],
  ['#ffffff', '#b9c4cf'],
  ['#c9ccd1', '#7d828a'],
  ['#e3c49a', '#a5663c'],
  ['#8d939b', '#4c525b'],
] as const;
const lastMoveColours = ['#9bc70069', '#ffff3380', '#f7c94c99', '#63a8ff80', '#ff7a5c70'];
const drawnColours = ['#15781bcc', '#882020cc', '#003088cc', '#e68f00cc', '#ffaa00cc'];
const accents = ['#3b7a57', '#3465a4', '#a0522d', '#6a5acd', '#b03a48', '#555'];
const fonts = ['Helvetica', 'Verdana', 'Georgia', 'Trebuchet MS'];
const people = ['Anna', 'Ben', 'Clara', 'David', 'Elif', 'Finn', 'Greta', 'Hugo'];

/** A position out of a game, after some moves of a puzzle. */
function drawGame() {
  const puzzle = oneOf(puzzles);
  const line = play(puzzle.fen, puzzle.moves.join(' ')).at(whole(1, puzzle.moves.length));
  const { position, lastMove } = line;
  return {
    fen: makeBoardFen(position.board),
    moves: writeDown(line).flatMap(({ moves }) => moves.map(({ san }) => san)),
    lastMove: [lastMove!.from, lastMove!.to],
    check: position.isCheck() ? position.board.kingOf(position.turn) : undefined,
  };
}

/** The recogniser has learned from these as well, but only after the first half had been drawn. */
const later = ['mindthecheck', 'mindthecheck-staunton', 'svelte-chess', 'gnome-chess'];

let newSets = 0;

/** Every second picture has a set that the recogniser did not know when this half was drawn. */
function drawSet(i: number): PieceSet {
  const wasThere = ({ name, newTo }: PieceSet) =>
    half === 'second' || (newTo !== 'second' && !later.includes(name));
  const isNew = i % 2 === 1;
  const sets = pieceSets.filter((set) => wasThere(set) && (set.newTo === half) === isNew);
  // They are not equally strange. So in the second half, all of them come equally often.
  return isNew && half === 'second' ? sets[newSets++ % sets.length]! : oneOf(sets);
}

async function imagesOf(set: PieceSet): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  for (const name of pieceNames) {
    const svg = await readFile(await sourceFile(set.address(name)));
    images.set(name, `data:image/svg+xml;base64,${svg.toString('base64')}`);
  }
  return images;
}

async function drawBoard(kind: string, set: PieceSet) {
  const game = drawGame();
  const blackBelow = kind === 'black' || (kind !== 'light' && chance(0.2));
  // Chessops counts from the lower left corner as White sees it, the picture from its upper left.
  const place = (square: number) => (blackBelow ? square ^ 7 : square ^ 56);
  const isMarked = kind === 'last-move' || chance(0.5);
  const [light, dark] = oneOf(squareColours);
  const drawn = kind === 'arrows' ? whole(1, 4) : 0;
  const board: BoardLook = {
    pieces: piecesIn(game.fen, blackBelow),
    images: await imagesOf(set),
    blackBelow,
    light,
    dark,
    grain: chance(0.12),
    pieceSize: between(0.86, 1),
    coordinates: oneOf(['none', 'inside', 'inside', 'outside']),
    lastMove: isMarked ? game.lastMove.map(place) : [],
    lastMoveColour: oneOf(lastMoveColours),
    check: game.check === undefined || chance(0.3) ? undefined : place(game.check),
    arrows: Array.from({ length: drawn }, () => {
      const from = whole(0, 63);
      const to = (from + whole(1, 63)) % 64;
      return { from, to, colour: oneOf(drawnColours) };
    }),
    circles: Array.from({ length: drawn ? whole(0, 2) : 0 }, () => {
      return { at: whole(0, 63), colour: oneOf(drawnColours) };
    }),
    dots: chance(0.15) ? Array.from({ length: whole(2, 8) }, () => whole(0, 63)) : [],
    corner: chance(0.4) ? whole(2, 6) : 0,
    frame: chance(0.1),
  };
  return { board, fen: game.fen, moves: game.moves };
}

/** What stands on the squares of the picture, from the upper left corner on. */
function piecesIn(fen: string, blackBelow: boolean): (string | undefined)[] {
  const squares = [...fen.replaceAll('/', '').replace(/\d/g, (empty) => '-'.repeat(+empty))].map(
    (letter) => {
      if (letter === '-') return undefined;
      const upper = letter.toUpperCase();
      return `${letter === upper ? 'w' : 'b'}${upper}`;
    },
  );
  return blackBelow ? squares.reverse() : squares;
}

const drawLook = (dark: boolean, moves: string[]): Look => {
  const first = whole(0, people.length - 1);
  const names: Look['names'] = [people[first]!, people[(first + 3) % people.length]!];
  const font = `${oneOf(fonts)}, sans-serif`;
  return { dark, accent: oneOf(accents), font, moves, names, bar: chance(0.3) };
};

/** A page, and how large the window is that shows it. */
interface Shot {
  html: string;
  width: number;
  height: number;
  /** How many points of the picture there are to a pixel of the page. */
  scale: number;
  /** Whether only a part of the board is on the picture. */
  isCut?: boolean;
}

/** Draws a page of a kind with a board of this size. */
function drawShot(kind: string, board: BoardLook, moves: string[]): Shot {
  const isDark = kind === 'dark' || (kind !== 'light' && chance(0.4));
  const look = drawLook(isDark, moves);
  if (kind === 'phone' || (!['light', 'dark', 'screen', 'cropped'].includes(kind) && chance(0.3))) {
    const width = whole(360, 430);
    const plain: BoardLook = { ...board, frame: false };
    if (board.coordinates === 'outside') plain.coordinates = 'inside';
    const html = phonePage(look, boardHtml(plain, width), width);
    return { html, width, height: 780, scale: oneOf([2, 3]) };
  }
  // Of squares that are no whole number of pixels, browsers make some larger than others.
  const size = whole(260, 640);
  const drawn = boardHtml(board, size);
  if (kind === 'screen') {
    const [width, height] = [whole(1280, 1728), whole(800, 1050)];
    return { html: screenPage(look, drawn, size), width, height, scale: 1 };
  }
  const scale = oneOf([1, 1, 2]);
  if (kind === 'cropped') {
    const html = barePage(look, drawn);
    return { html, width: size + 120, height: size + 120, scale, isCut: true };
  }
  return { html: sitePage(look, drawn, size), width: size + 380, height: size + 190, scale };
}

/** What to photograph: only the board, and of one or two of its sides a part is missing. */
async function cut(page: Page) {
  const { x, y, width } = (await page.locator('.board').boundingBox())!;
  const missing = () => between(0.08, 0.45) * (width / 8);
  // At the other sides there is still something of what is around the board.
  const sides = Array.from({ length: 4 }, () => -between(0, 30));
  sides[whole(0, 3)] = missing();
  if (chance(0.5)) sides[whole(0, 3)] = missing();
  const [left, top, right, bottom] = sides as [number, number, number, number];
  return { x: x + left, y: y + top, width: width - left - right, height: width - top - bottom };
}

const listFile = join(folder, 'list.json');
const known: Screenshot[] = JSON.parse(await readFile(listFile, 'utf8').catch(() => '[]'));
await rm(join(folder, half), { recursive: true, force: true });
await mkdir(join(folder, half), { recursive: true });
const browser = await chromium.launch();
const made: Screenshot[] = [];
let total = 0;

async function take(name: string, shot: Shot, seen: Omit<Screenshot, 'file'>) {
  const { width, height, scale } = shot;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(shot.html);
  const clip = shot.isCut ? await cut(page) : undefined;
  const board = seen.fen ? (await page.locator('.board').boundingBox())! : undefined;
  if (board) {
    const [x, y] = [board.x - (clip?.x ?? 0), board.y - (clip?.y ?? 0)];
    seen.board = [x, y, board.width].map((pixels) => Math.round(pixels * scale * 10) / 10);
  }
  const picture = writePng(readPng(await page.screenshot({ clip })));
  await page.close();
  const file = `${half}/${name}.png`;
  await writeFile(join(folder, file), picture);
  made.push({ file, ...seen });
  total += picture.length;
}

for (const kind of kinds) {
  for (let i = 0; i < EACH; i++) {
    const set = drawSet(i);
    const { board, fen, moves } = await drawBoard(kind, set);
    const { blackBelow } = board;
    const seen = { kind, pieces: set.name, fen, blackBelow };
    await take(`${kind}-${i + 1}`, drawShot(kind, board, moves), seen);
  }
}
for (const [i, page] of otherPages.entries()) {
  const html = page(drawLook(chance(0.4), []));
  await take(`none-${i + 1}`, { html, width: 900, height: 640, scale: 1 }, { kind: 'none' });
}
for (let i = 0; i < 4; i++) {
  const size = whole(220, 380);
  const first = await drawBoard('two', drawSet(i));
  const second = await drawBoard('two', drawSet(i));
  const boards = [first, second].map(({ board }) => boardHtml(board, size)).join('');
  const html = twoBoardsPage(drawLook(chance(0.4), []), boards);
  const shot = { html, width: size * 2 + 120, height: size + 120, scale: 1 };
  await take(`two-${i + 1}`, shot, { kind: 'two' });
}
await browser.close();

// One picture in each line, so that changes can be read.
const others = known.filter(({ file }) => !file.startsWith(half));
const lines = (half === 'first' ? [...made, ...others] : [...others, ...made]).map((one) =>
  JSON.stringify(one),
);
await writeFile(listFile, `[\n${lines.join(',\n')}\n]\n`);
console.log(`${made.length} pictures, ${(total / 1e6).toFixed(1)} MB`);
