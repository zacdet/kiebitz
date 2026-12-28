/**
 * Teaches the recogniser that reads boards from screenshots, from the beginning:
 *
 *     PYTHON=<Python 3.12 or newer with numpy and torch> pnpm recogniser
 *
 * This part draws what there is to learn from: the pieces of many sets, the signs along the edge of
 * a board in many fonts, and positions out of games. `recogniser/train.py` makes boards of all that
 * and writes what the nets have learned into `src/image/recogniser.bin`.
 */
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { DATABASE, readDatabase } from './lichess';
import { iconSets, signFonts, symbolFonts } from './recogniser/material';
import { pieceNames, pieceSets } from './screenshots/piece-sets';
import { sourceFile } from './source-file';

const folder = join(homedir(), '.cache/freibauer/recogniser');
const goal = join(import.meta.dirname, '../src/image/recogniser.bin');

const onNpm = (path: string) => `https://cdn.jsdelivr.net/npm/${path}`;

const roles = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

/** The chess symbols of a font */
const symbols = { white: '♔♕♖♗♘♙', black: '♚♛♜♝♞♟' };

/** The signs, and then letters that only look a bit like them. */
const signs = '12345678abcdefghABCDEFGH09kmnrstxQRKN#+iloy';

/** So many points a picture of a piece is wide and high, and so many a sign. */
const PIECE = 160;
const SIGN = 64;

const load = async (path: string) => readFile(await sourceFile(onNpm(path)));

const browser = await chromium.launch();
const page = await browser.newPage();

/** Draws pictures one after the other, each as large as there is room for it. */
const drawImages = (svgs: string[]): Promise<number[]> =>
  page.evaluate(
    async ({ addresses, size }) => {
      const canvas = new OffscreenCanvas(size, size);
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      const all = new Uint8Array(addresses.length * size * size * 4);
      for (const [i, address] of addresses.entries()) {
        const image = new Image();
        image.src = address;
        await image.decode();
        const scale = size / Math.max(image.width, image.height);
        const [width, height] = [image.width * scale, image.height * scale];
        context.clearRect(0, 0, size, size);
        context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
        all.set(context.getImageData(0, 0, size, size).data, i * size * size * 4);
      }
      // Four numbers in one are a lot faster to hand over.
      return [...new Uint32Array(all.buffer)];
    },
    {
      addresses: svgs.map(
        (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
      ),
      size: PIECE,
    },
  );

/** Of an icon, both sides have the same shape. White is filled and has a dark line around it. */
function asPiece(icon: string, isWhite: boolean): string {
  const [, x, y, width, height] = icon.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/)!.map(Number);
  const side = Math.max(width!, height!) * 1.16;
  const box = [x! + width! / 2 - side / 2, y! + height! / 2 - side / 2, side, side].join(' ');
  const [fill, line] = isWhite ? ['#fafafa', '#141414'] : ['#161616', '#161616'];
  const own = icon.includes('stroke="currentColor"') ? '' : `stroke-width:${side / 26};`;
  const style = `fill:${fill};stroke:${line};${own}paint-order:stroke`;
  const inside = icon.slice(icon.indexOf('>', icon.indexOf('<svg')) + 1);
  const caps = 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const size = `width="${PIECE}" height="${PIECE}" viewBox="${box}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} ${caps} style="${style}">${inside}`;
}

/** Makes a font the one that is drawn with. */
const useFont = (file: Buffer) =>
  page.evaluate(
    async (address) => {
      const font = new FontFace('drawn', `url(${address})`);
      document.fonts.clear();
      document.fonts.add(await font.load());
    },
    `data:font/woff2;base64,${file.toString('base64')}`,
  );

/** How the symbols of a font become pieces: only lines, or filled with white, or both sides full */
const symbolStyles = ['lines', 'filled', 'full'];

const drawSymbols = (style: string): Promise<number[]> =>
  page.evaluate(
    ({ white, black, style, size }) => {
      const context = new OffscreenCanvas(size, size).getContext('2d', {
        willReadFrequently: true,
      })!;
      // All of a font become larger or smaller together, so that a pawn stays smaller than a king.
      context.font = '100px drawn';
      const boxes = [...white, ...black].map((symbol) => context.measureText(symbol));
      const most = (side: (box: TextMetrics) => number) => Math.max(...boxes.map(side));
      const down = most((box) => box.actualBoundingBoxDescent);
      const up = most((box) => box.actualBoundingBoxAscent);
      const wide = most((box) => box.actualBoundingBoxLeft + box.actualBoundingBoxRight);
      const scale = (size - 24) / Math.max(up + down, wide);
      context.font = `${100 * scale}px drawn`;
      context.lineJoin = 'round';
      const all = new Uint8Array(12 * size * size * 4);
      for (let i = 0; i < 12; i++) {
        const isWhite = i < 6;
        const [lines, full] = [white[i % 6]!, black[i % 6]!];
        const box = context.measureText(isWhite && style !== 'full' ? lines : full);
        const x = (size - box.actualBoundingBoxRight + box.actualBoundingBoxLeft) / 2;
        const y = size - 12 - down * scale;
        context.clearRect(0, 0, size, size);
        if (isWhite && style === 'full') {
          context.lineWidth = 9;
          context.strokeStyle = '#141414';
          context.strokeText(full, x, y);
        }
        context.fillStyle = isWhite ? '#fafafa' : '#161616';
        if (!isWhite || style !== 'lines') context.fillText(full, x, y);
        context.fillStyle = '#161616';
        if (isWhite && style !== 'full') context.fillText(lines, x, y);
        all.set(context.getImageData(0, 0, size, size).data, i * size * size * 4);
      }
      return [...new Uint32Array(all.buffer)];
    },
    { ...symbols, style, size: PIECE },
  );

/** Of the signs, only how far they cover each point is needed. */
const drawSigns = (): Promise<number[]> =>
  page.evaluate(
    ({ signs, size }) => {
      const context = new OffscreenCanvas(size, size).getContext('2d', {
        willReadFrequently: true,
      })!;
      // Digits are half as high as the picture then.
      context.font = '44px drawn';
      context.textAlign = 'center';
      const all = new Uint8Array(signs.length * size * size);
      [...signs].forEach((sign, i) => {
        context.clearRect(0, 0, size, size);
        context.fillText(sign, size / 2, size * 0.75);
        const { data } = context.getImageData(0, 0, size, size);
        for (let at = 0; at < size * size; at++) all[i * size * size + at] = data[at * 4 + 3]!;
      });
      return [...new Uint32Array(all.buffer)];
    },
    { signs, size: SIGN },
  );

const names: string[] = [];
const pieces: Buffer[] = [];
const letters: Buffer[] = [];
const bytesOf = (numbers: number[]) => Buffer.from(Uint32Array.from(numbers).buffer);

for (const { name, address, newTo } of pieceSets) {
  // These are for the test, so it must never see them.
  if (newTo === 'second') continue;
  const svgs = await Promise.all(
    pieceNames.map(async (piece) => readFile(await sourceFile(address(piece)), 'utf8')),
  );
  names.push(name);
  pieces.push(bytesOf(await drawImages(svgs)));
}
for (const { name, icon } of iconSets) {
  const icons: Record<string, string> = {};
  for (const [letter, role] of Object.entries(roles)) {
    icons[letter] = (await load(icon(role))).toString();
  }
  names.push(name);
  pieces.push(
    bytesOf(
      await drawImages(pieceNames.map((piece) => asPiece(icons[piece[1]!]!, piece[0] === 'w'))),
    ),
  );
}
for (const { name, file } of symbolFonts) {
  await useFont(await load(file));
  for (const style of symbolStyles) {
    names.push(`${name}-${style}`);
    pieces.push(bytesOf(await drawSymbols(style)));
  }
}
for (const file of signFonts) {
  await useFont(await load(file));
  letters.push(bytesOf(await drawSigns()));
}
await browser.close();

/** Every 25th position is enough, about 250,000 of them. */
const EVERY = 25;
const positions: Buffer[] = [];
let row = 0;
for await (const { fen } of readDatabase(await sourceFile(DATABASE))) {
  if (row++ % EVERY) continue;
  const board = fen.split(' ')[0]!.replaceAll('/', '');
  const squares = board.replace(/\d/g, (empty) => '.'.repeat(+empty));
  positions.push(Buffer.from([...squares].map((piece) => '.KQRBNPkqrbnp'.indexOf(piece))));
}

/** Writes a list of numbers from 0 to 255 as NumPy reads it. */
async function writeList(name: string, parts: Buffer[], shape: number[]) {
  const head = `{'descr': '|u1', 'fortran_order': False, 'shape': (${shape.join(', ')}), }`;
  // All of it before the numbers takes up a multiple of 64 bytes and ends with a new line.
  const padded = `${head.padEnd(Math.ceil((head.length + 11) / 64) * 64 - 11)}\n`;
  const begin = Buffer.from([0x93, ...Buffer.from('NUMPY'), 1, 0, padded.length, 0]);
  begin.writeUInt16LE(padded.length, 8);
  await writeFile(join(folder, name), Buffer.concat([begin, Buffer.from(padded), ...parts]));
}

await mkdir(folder, { recursive: true });
await writeFile(join(folder, 'pieces.txt'), names.join('\n'));
await writeList('pieces.npy', pieces, [names.length, 12, PIECE, PIECE, 4]);
await writeList('signs.npy', letters, [signFonts.length, signs.length, SIGN, SIGN]);
await writeList('positions.npy', positions, [positions.length, 64]);
console.log(`${names.length} sets, ${signFonts.length} fonts, ${positions.length} positions`);

const training = join(import.meta.dirname, 'recogniser/train.py');
const { PYTHON } = process.env;
if (PYTHON) spawnSync(PYTHON, [training, folder, goal], { stdio: 'inherit' });
else console.log(`Now run: python ${training} ${folder} ${goal}`);
