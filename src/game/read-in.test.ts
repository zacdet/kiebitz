import { INITIAL_FEN } from 'chessops/fen';
import { expect, test } from 'vitest';
import { readGame, type ReadableGame } from './pgn';
import { fromLichess, inFile } from './pgn.test-support';
import { entriesFrom, idOf } from './read-in';

const read = (text: string) => readGame(text) as ReadableGame;

test('a game from a file is kept like any other, with where it is from instead of an opponent', () => {
  expect(entriesFrom(read(fromLichess), 'white', 1479.6)).toEqual([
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
    // The file does not always say how long somebody has thought about a move.
    { kind: 'move', move: 'f2f3', duration: 0 },
    { kind: 'move', move: 'e7e5', duration: 0 },
    { kind: 'move', move: 'g2g4', duration: 0 },
    { kind: 'move', move: 'd8h4', duration: 0 },
    { kind: 'end', by: 'checkmate', winner: 'black' },
  ]);
});

test('a game always has the same id, whatever else a file says about it', () => {
  const id = idOf(read(fromLichess));
  // Whoever has read it in before would get it once more if this ever changed.
  expect(id).toBe('d2c55017e9c4d362b7558f1d34059cc4');
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  expect(idOf(read(inFile(players, '1. f3 e5 2. g4 Qh4# 0-1')))).toBe(id);
});

test('another game has another one', () => {
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  const games: [headers: Record<string, string>, moves: string][] = [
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
  const ids = games.map(([headers, moves]) => idOf(read(inFile(headers, moves))));
  expect(new Set(ids).size).toBe(games.length);
});
