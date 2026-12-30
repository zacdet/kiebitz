import { INITIAL_FEN } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import { versionOf } from './entry';
import { begin, kept, readIn } from './game.test-support';
import { readGame, type ReadableGame } from './pgn';
import { fromLichess, inFile } from './pgn.test-support';
import { entriesFrom, idOf, namesIn, sideOf } from './read-in';
import { summarize } from './summary';

const read = (text: string) => readGame(text) as ReadableGame;

test('a game from a file is kept like any other, with where it is from instead of an opponent', () => {
  expect(entriesFrom(read(fromLichess), 'white', 1479.6)).toEqual([
    { kind: 'elsewhere' },
    // Not every file says how long somebody has thought about a move, so this never does.
    { kind: 'move', move: 'f2f3', duration: 0 },
    { kind: 'move', move: 'e7e5', duration: 0 },
    { kind: 'move', move: 'g2g4', duration: 0 },
    { kind: 'move', move: 'd8h4', duration: 0 },
    { kind: 'end', by: 'checkmate', winner: 'black' },
    {
      kind: 'beginning',
      player: 'white',
      source: {
        white: 'InventedRook',
        black: 'MadeUpPawn',
        date: '2026-11-12T18:03:11Z',
        site: 'https://lichess.org/madeup01',
      },
      start: INITIAL_FEN,
      strength: 1480,
    },
  ]);
});

test('whoever cannot read the first entry cannot read the beginning either', () => {
  const [first, ...others] = entriesFrom(read(fromLichess), 'white', 1500);
  // Otherwise the game would come without its first move, instead of not at all.
  expect(versionOf(others.at(-1)!)).toBeGreaterThanOrEqual(versionOf(first!));
});

test('a game always has the same id, whatever else a file says about it', () => {
  const id = idOf(read(fromLichess));
  // Whoever has read it in before would get it once more if this ever changed.
  expect(id).toBe('0e2157e16742733ba2c2120269453562');
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  const same = read(inFile(players, '1. f3 e5 2. g4 Qh4# 0-1'));
  expect(idOf(same)).toBe(id);
  // What the app makes of the result is no part of it.
  expect(idOf({ ...same, end: { by: 'elsewhere', winner: 'black' } })).toBe(id);
});

test('another game has another one', () => {
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  const games: [tags: Record<string, string>, moves: string][] = [
    [players, '1. f3 e5 1-0'],
    // The same moves, but somebody else has won, or nobody.
    [players, '1. f3 e5 0-1'],
    [players, '1. f3 e5 1/2-1/2'],
    [players, '1. f3 e5 *'],
    [players, '1. f3 e5 2. g4 1-0'],
    [{ White: 'MadeUpPawn', Black: 'InventedRook' }, '1. f3 e5 1-0'],
    [{ White: 'InventedRook' }, '1. f3 e5 1-0'],
    [{ Black: 'InventedRook' }, '1. f3 e5 1-0'],
    [{}, '1. f3 e5 1-0'],
    // White has only one rook.
    [
      { ...players, FEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN1 w Qkq - 0 1' },
      '1. f3 e5 1-0',
    ],
  ];
  const ids = games.map(([tags, moves]) => idOf(read(inFile(tags, moves))));
  expect(new Set(ids).size).toBe(games.length);
});

test('whoever has read in a game before is known by their name', () => {
  const before = (tags: Record<string, string>, player: Color) =>
    summarize(kept(JSON.stringify(tags), readIn(inFile(tags, '1. e4 1-0'), player)));
  const names = namesIn([
    ...before({ White: 'InventedRook', Black: 'MadeUpPawn' }, 'white'),
    // They have another name on the other website.
    ...before({ White: 'NobodysBishop', Black: 'Invented_Rook' }, 'black'),
    // Nobody knows who that was.
    ...before({ Black: 'MadeUpPawn' }, 'white'),
    ...summarize(kept('here', begin('white').entries)),
  ]);
  expect(sideOf({ white: 'InventedRook', black: 'NobodysBishop' }, names)).toBe('white');
  expect(sideOf({ white: 'MadeUpPawn', black: 'Invented_Rook' }, names)).toBe('black');
  // Two of their own names, two others, or none at all
  expect(sideOf({ white: 'InventedRook', black: 'Invented_Rook' }, names)).toBeUndefined();
  expect(sideOf({ white: 'MadeUpPawn', black: 'NobodysBishop' }, names)).toBeUndefined();
  expect(sideOf({}, names)).toBeUndefined();
  // Whoever has no name may be anybody.
  expect(sideOf({ black: 'NobodysBishop' }, names)).toBeUndefined();
  expect(sideOf({ white: 'InventedRook' }, namesIn([]))).toBeUndefined();
});
