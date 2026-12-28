import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { describe, expect, onTestFinished, test } from 'vitest';
import { readDatabase, type Row } from './lichess.ts';
import { sourceFile, startOfFile } from './source-file.ts';

const header =
  'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate';
const row =
  '0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8 d6d8 f6d8,1460,75,96,37953,advantage endgame short,https://lichess.org/game/F8M8OS71#53,,';

test('downloads the database only if it is not there yet', async () => {
  let downloads = 0;
  const packed = zstdCompressSync(`${header}\n${row}\n`);
  const url = await serve((_, response) => {
    downloads++;
    response.end(packed);
  });
  const folder = join(await emptyFolder(), 'not', 'there', 'yet');
  const file = await sourceFile(url, folder);
  expect(file).toBe(join(folder, 'database.csv.zst'));
  expect(await sourceFile(url, folder)).toBe(file);
  expect(downloads).toBe(1);
  expect(await rowsOf(file)).toEqual([
    {
      id: '0000D',
      fen: '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
      moves: 'd3d6 f8d8 d6d8 f6d8',
      rating: 1460,
      deviation: 75,
      popularity: 96,
      plays: 37953,
      themes: 'advantage endgame short',
      openings: '',
    },
  ]);
});

test('does not take another version of a file for the one that is asked for', async () => {
  const url = await serve((request, response) => void response.end(request.url));
  const folder = await emptyFolder();
  for (const version of ['/first/puzzles.csv', '/second/puzzles.csv']) {
    const file = await sourceFile(new URL(version, url).href, folder);
    expect(await readFile(file, 'utf8')).toBe(version);
  }
});

describe('of a file that is far too large', () => {
  /** It has 26 bytes, and it sends any part of them. */
  const answer: RequestListener = ({ headers }, response) => {
    const [, end] = /^bytes=0-(\d+)$/.exec(headers.range!)!;
    response.writeHead(206).end('abcdefghijklmnopqrstuvwxyz'.slice(0, +end! + 1));
  };

  test('downloads only the start, and never takes that for the whole', async () => {
    const url = await serve(answer);
    const folder = await emptyFolder();
    const file = await startOfFile(url, 5, folder);
    expect(await readFile(file, 'utf8')).toBe('abcde');
    expect(await readFile(await startOfFile(url, 7, folder), 'utf8')).toBe('abcdefg');
    expect(await readdir(folder)).not.toContain('database.csv.zst');
  });

  test('stops if it would get all of it', async () => {
    const url = await serve((_, response) => void response.end('everything'));
    const folder = await emptyFolder();
    await expect(startOfFile(url, 5, folder)).rejects.toThrow('200');
    expect(await readdir(folder)).toEqual([]);
  });
});

test('does not take a broken download for the database', async () => {
  const url = await serve((_, response) => {
    response.writeHead(200, { 'content-length': 1000 }).write('half');
    setTimeout(() => response.destroy(), 50);
  });
  const folder = await emptyFolder();
  await expect(sourceFile(url, folder)).rejects.toThrow();
  expect(await readdir(folder)).not.toContain('database.csv.zst');
});

test.each([
  ['a row that is cut off', `${header}\n${row.slice(0, 60)}`],
  ['a rating that is no number', `${header}\n${row.replace('1460', '')}`],
  ['a missing column', `${header.replace('Rating,', '')}\n${row}`],
])('stops at %s', async (_, text) => {
  const file = join(await emptyFolder(), 'database.csv.zst');
  await writeFile(file, zstdCompressSync(text));
  await expect(rowsOf(file)).rejects.toThrow();
});

async function rowsOf(file: string): Promise<Row[]> {
  const rows = [];
  for await (const row of readDatabase(file)) rows.push(row);
  return rows;
}

async function emptyFolder(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'freibauer-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  return folder;
}

/** Answers on this computer in place of Lichess. */
async function serve(answer: RequestListener): Promise<string> {
  const server = createServer(answer);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  onTestFinished(() => void server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/database.csv.zst`;
}
