import { INITIAL_FEN } from 'chessops/fen';
import { expect, test } from 'vitest';
import { readGame } from './pgn';
import { fromChessCom, fromLichess, inFile } from './pgn.test-support';

test('a game from Lichess says who has played it, when and where, and how it went', () => {
  expect(readGame(fromLichess)).toEqual({
    source: {
      white: 'InventedRook',
      black: 'MadeUpPawn',
      date: '2026-11-12T18:03:11Z',
      site: 'https://lichess.org/madeup01',
    },
    result: '0-1',
    start: INITIAL_FEN,
    // Neither the comments nor other moves that somebody has thought about are part of it.
    moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
    end: { by: 'checkmate', winner: 'black' },
  });
});

test('so does one from Chess.com, and it may have ended without the board', () => {
  expect(readGame(fromChessCom)).toEqual({
    source: {
      white: 'MadeUpPawn',
      black: 'NobodysBishop',
      date: '2026-11-13T07:15:42Z',
      site: 'https://www.chess.com/game/live/100000000001',
    },
    result: '1-0',
    start: INITIAL_FEN,
    // The pawn takes another one in passing, and both kings castle.
    moves: 'e2e4 e7e6 e4e5 d7d5 e5d6 c7d6 g1f3 g8f6 f1e2 f8e7 e1g1 e8g8'.split(' '),
    end: { by: 'elsewhere', winner: 'white' },
  });
});

test.each([
  { moves: '1. e4 e5 1/2-1/2', end: { by: 'elsewhere' } },
  { moves: '1. e4 e5 0-1', end: { by: 'elsewhere', winner: 'black' } },
  // Nobody has played on.
  { moves: '1. e4 e5 *', end: { by: 'abandoned' } },
  { moves: '*', end: { by: 'abandoned' } },
  { FEN: '7k/5K2/8/8/8/8/8/6Q1 w - - 0 1', moves: '1. Qg6 1/2-1/2', end: { by: 'stalemate' } },
])('$moves means that it has ended like this: $end', ({ moves, end, ...headers }) => {
  expect(readGame(inFile(headers, moves))).toMatchObject({ end });
});

test.each([
  { headers: {}, source: {} },
  { headers: { White: '?', Black: '', Date: '????.??.??', Site: '?' }, source: {} },
  { headers: { White: ' MadeUpPawn ' }, source: { white: 'MadeUpPawn' } },
  // Without the time, nobody knows more than the day.
  { headers: { Date: '2026.11.12' }, source: { date: '2026-11-12' } },
  { headers: { UTCDate: '2026.11.12', UTCTime: '?' }, source: { date: '2026-11-12' } },
  // Where the player was, it may have been another day.
  {
    headers: { Date: '2026.11.13', UTCDate: '2026.11.12', UTCTime: '23:03:11' },
    source: { date: '2026-11-12T23:03:11Z' },
  },
  { headers: { Date: '2026.11.??' }, source: {} },
  { headers: { Date: '2026.13.12' }, source: {} },
  { headers: { Date: '2026.02.30' }, source: {} },
  {
    headers: { Date: '2026.11.12', UTCDate: '2026.11.12', UTCTime: '25:00:00' },
    source: { date: '2026-11-12' },
  },
  { headers: { Site: 'Nowhere' }, source: { site: 'Nowhere' } },
])('of $headers, the app takes over $source', ({ headers, source }) => {
  expect(readGame(inFile(headers, '1. e4 1-0')).source).toEqual(source);
});

test('a game may begin with a position of its own', () => {
  const FEN = 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 3 20';
  // Lichess calls that a variant, although the rules are the usual ones.
  const headers = { FEN, SetUp: '1', Variant: 'From Position' };
  const game = readGame(inFile(headers, '20... O-O-O 21. O-O Rd2 0-1'));
  expect(game).toMatchObject({ start: FEN, moves: ['e8c8', 'e1g1', 'd8d2'] });
});

test('it is over as soon as nobody can give mate any more, although some people play on', () => {
  const FEN = '8/8/4k3/8/8/4Kp2/8/8 w - - 0 60';
  const game = readGame(inFile({ FEN }, '60. Kxf3 Ke5 61. Ke3 1/2-1/2'));
  expect(game).toMatchObject({ moves: ['e3f3'], end: { by: 'tooFewPieces' } });
});

test('it may go on after the same position has come up three times', () => {
  const game = readGame(inFile({}, '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 1-0'));
  expect(game).toMatchObject({ end: { by: 'elsewhere', winner: 'white' } });
  expect(game.failed ?? game.moves).toHaveLength(9);
});

test.each([
  { Variant: 'Chess960', FEN: 'nrbbqnkr/pppppppp/8/8/8/8/PPPPPPPP/NRBBQNKR w KQkq - 0 1' },
  { Variant: 'Crazyhouse' },
  { Variant: 'Something new' },
  // Nobody has said it, but in the usual chess, the king could not castle from there.
  { FEN: 'nrbbqnkr/pppppppp/8/8/8/8/PPPPPPPP/NRBBQNKR w KQkq - 0 1' },
  { FEN: '1r2k3/8/8/8/8/8/8/4K3 w b - 0 1' },
])('the app cannot do anything with a variant: %o', (headers) => {
  const game = readGame(inFile({ White: 'MadeUpPawn', ...headers }, '1. c3 1-0'));
  expect(game).toEqual({
    source: { white: 'MadeUpPawn' },
    result: '1-0',
    failed: { kind: 'variant' },
  });
});

test.each(['Standard', 'standard', 'Chess', 'From Position'])('%s is no variant', (Variant) => {
  expect(readGame(inFile({ Variant }, '1. c3 1-0'))).toMatchObject({ moves: ['c2c3'] });
});

const failed = (headers: Partial<Record<string, string>>, moves: string) =>
  readGame(inFile(headers, moves)).failed;

test.each([
  { FEN: 'somewhere' },
  // Nobody has a king.
  { FEN: '8/8/8/8/8/8/8/8 w - - 0 1' },
  // White is to move and could take the king.
  { FEN: '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1' },
  // The engine must never get to see ten queens.
  { FEN: '4k3/8/8/8/8/8/QQQQQ3/QQQQQK2 w - - 0 1' },
])('nobody can begin with a position that cannot come up: %o', (headers) => {
  expect(failed(headers, '1. Kf2 1-0')).toEqual({ kind: 'start' });
});

test.each([
  { moves: '1. e4 e5 2. Ke3 Nf6 1-0', number: 2 },
  { moves: '1. e4 Ke6 1-0', number: 1 },
  { moves: '1. e4 -- 2. d4 1-0', number: 1 },
  // After mate, there is nothing left to play.
  { moves: '1. f3 e5 2. g4 Qh4# 3. a3 0-1', number: 3 },
  { FEN: 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 3 20', moves: '20... O-O 21. Kg3 1-0', number: 21 },
])('$moves breaks the rules at move $number', ({ moves, number, ...headers }) => {
  expect(failed(headers, moves)).toEqual({ kind: 'move', number });
});

test.each([fromLichess, fromChessCom])('the app notices wherever a file breaks off', (whole) => {
  const text = whole.trimEnd();
  expect(readGame(text).failed).toBeUndefined();
  for (let length = 1; length < text.length; length++) {
    const part = text.slice(0, length);
    expect(readGame(part).failed, part).toEqual({ kind: 'cutOff' });
  }
});

test('the moves may go on after a break, on whatever kind of computer the file was written', () => {
  const moves = '1. e4 { A line\n\n[%clk 0:05:00] } e5\n\n2. Nf3\n{[%clk 0:04:58]} 1-0';
  for (const text of [inFile({}, moves), inFile({}, moves).replaceAll('\n', '\r\n')]) {
    expect(readGame(text)).toMatchObject({ moves: ['e2e4', 'e7e5', 'g1f3'] });
  }
});
