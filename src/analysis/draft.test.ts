import { Chess } from 'chessops/chess';
import { makeBoardFen, makeFen, parseFen } from 'chessops/fen';
import { SquareSet } from 'chessops/squareSet';
import { makeSquare } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { Draft } from './draft';

const draftOf = (fen: string) => Draft.of(parseFen(fen).unwrap());

/** The pieces on the board and who is to move. */
const shown = ({ board, turn }: Draft) => `${makeBoardFen(board)} ${turn?.[0] ?? '?'}`;

describe('pieces', () => {
  const draft = draftOf('4k3/8/8/8/3pP3/8/8/R3K2R b');
  const [a1, d4, e1, e3, e4, g1] = [0, 27, 4, 20, 28, 6];

  test('one comes onto the board', () => {
    const queen = { color: 'black', role: 'queen' } as const;
    expect(shown(draft.put(queen, g1))).toBe('4k3/8/8/8/3pP3/8/8/R3K1qR b');
  });

  test('whatever stood there is gone', () => {
    const queen = { color: 'black', role: 'queen' } as const;
    expect(shown(draft.put(queen, a1))).toBe('4k3/8/8/8/3pP3/8/8/q3K2R b');
    expect(shown(draft.move(e4, d4))).toBe('4k3/8/8/8/3P4/8/8/R3K2R b');
  });

  test('one goes to another square, and nothing else happens', () => {
    // In a game, the first would be castling, and the second would take in passing.
    expect(shown(draft.move(e1, g1))).toBe('4k3/8/8/8/3pP3/8/8/R5KR b');
    expect(shown(draft.move(d4, e3))).toBe('4k3/8/8/8/4P3/4p3/8/R3K2R b');
  });

  test('where none stands, none can leave', () => {
    expect(shown(draft.move(e3, a1))).toBe(shown(draft));
    expect(shown(draft.remove(e3))).toBe(shown(draft));
  });

  test('one goes away', () => {
    expect(shown(draft.remove(e4))).toBe('4k3/8/8/8/3p4/8/8/R3K2R b');
  });

  test('all of them go away, or stand as at the start of a game', () => {
    expect(shown(draft.clear())).toBe('8/8/8/8/8/8/8/8 b');
    expect(shown(Draft.start())).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w');
  });

  test('somebody says who is to move', () => {
    expect(shown(draft.withTurn('white'))).toBe('4k3/8/8/8/3pP3/8/8/R3K2R w');
    const { board } = draft;
    expect(shown(Draft.of({ board }))).toBe('4k3/8/8/8/3pP3/8/8/R3K2R ?');
  });

  test('neither the draft nor what it began with ever changes', () => {
    const game = Chess.default();
    const first = Draft.of(game);
    first.put({ color: 'white', role: 'king' }, e4);
    first.move(e1, e4);
    first.remove(e1);
    expect(shown(first)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w');
    expect(makeBoardFen(game.board)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
  });
});

describe('castling', () => {
  test.each([
    ['r3k2r/8/8/8/8/8/8/R3K2R w', 'a1 h1 a8 h8'],
    ['r3k3/8/8/8/8/8/8/4K2R w', 'h1 a8'],
    // Neither with a king that has moved
    ['r2k3r/8/8/8/8/8/8/R4K1R w', ''],
    // nor with a rook that has, nor with one of the other side
    ['1r2k1r1/8/8/8/8/7R/8/r3K2r w', ''],
    ['4k3/8/8/8/8/8/8/8 w', ''],
  ])('%s: with %s', (position, rooks) => {
    expect([...draftOf(position).castlingRooks].map(makeSquare).join(' ')).toBe(rooks);
  });
});

describe('the position that comes out of it', () => {
  const draft = draftOf('r3k2r/8/8/8/8/8/8/R3K2R b');
  const h1 = SquareSet.fromSquare(7);
  const fen = (made: Draft, castling: SquareSet) => makeFen(made.position(castling).toSetup());

  test('nobody can castle unless somebody says so', () => {
    expect(fen(draft, SquareSet.empty())).toBe('r3k2r/8/8/8/8/8/8/R3K2R b - - 0 1');
    expect(fen(draft, h1.with(56))).toBe('r3k2r/8/8/8/8/8/8/R3K2R b Kq - 0 1');
  });

  test('a rook that has left its corner since then counts no more', () => {
    expect(fen(draft.remove(7), h1)).toBe('r3k2r/8/8/8/8/8/8/R3K3 b - - 0 1');
  });

  test('a flaw stands in its way', () => {
    expect(draft.flaw).toBeUndefined();
    expect(draft.clear().flaw?.kind).toBe('noKing');
  });
});
