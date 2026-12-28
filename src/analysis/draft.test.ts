import { Chess } from 'chessops/chess';
import { makeBoardFen, makeFen, parseFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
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

describe('read from a picture', () => {
  const [a4, d4, e4, h5, a8] = [24, 27, 28, 39, 56];
  const { board } = draftOf('4k3/8/8/8/3pP3/8/8/R3K2R w');
  const queen = { color: 'black', role: 'queen' } as const;
  const nothing = { unsure: [], isViewSure: true, isUnusual: false };
  const read = Draft.of({ board }, { ...nothing, unsure: [d4, e4, h5] });
  const unsure = (draft: Draft) => [...draft.unsure].map(makeSquare).join(' ');

  test('a square stays unsure until somebody confirms it or changes it', () => {
    expect(unsure(read)).toBe('d4 e4 h5');
    expect(unsure(read.confirm(h5))).toBe('d4 e4');
    expect(shown(read.confirm(h5))).toBe(shown(read));
    expect(unsure(read.put(queen, h5))).toBe('d4 e4');
    expect(unsure(read.remove(e4))).toBe('d4 h5');
    // Whatever stood on either of them, somebody has seen to it.
    expect(unsure(read.move(e4, h5))).toBe('d4');
    expect(unsure(read.put(queen, a8))).toBe('d4 e4 h5');
    expect(unsure(read.withTurn('white').toggleCastling(a8))).toBe('d4 e4 h5');
  });

  test('the app asks about one thing after the other, as one reads them on the screen', () => {
    /** What it asks about if somebody confirms all of it. */
    const asked = (draft: Draft, bottom: Color) => {
      const doubts = [];
      for (let doubt; (doubt = draft.doubt(bottom)) !== undefined; draft = draft.confirm(doubt)) {
        doubts.push(typeof doubt === 'number' ? makeSquare(doubt) : doubt);
      }
      return doubts.join(' ');
    };
    const open = { unsure: [d4, e4, h5], isViewSure: false, isUnusual: true };
    expect(asked(Draft.of({ board }, open), 'white')).toBe('view h5 d4 e4 all');
    expect(asked(Draft.of({ board }, open), 'black')).toBe('view e4 d4 h5 all');
    expect(asked(Draft.of({ board }, nothing), 'white')).toBe('');
    // Whatever somebody puts onto an empty board, or has set up without a picture, is what they mean.
    expect(asked(Draft.of({ board }, open).clear(), 'white')).toBe('');
    expect(asked(Draft.of({ board }), 'white')).toBe('');
  });

  test.each([
    ['the view', { ...nothing, isViewSure: false }, 'view'],
    ['a square', { ...nothing, unsure: [h5] }, h5],
    ['the board as a whole', { ...nothing, isUnusual: true }, 'all'],
  ] as const)('a position is not there yet while %s is open', (_, open, doubt) => {
    const draft = Draft.of({ board, turn: 'white' }, { ...open, unsure: [...open.unsure] });
    expect(draft.position()).toBeUndefined();
    expect(draft.confirm(doubt).position()).toBeDefined();
  });

  test('seen from the other side, all of it is on the opposite square', () => {
    const doubtful = Draft.of({ board }, { ...nothing, unsure: [d4, e4, h5], isViewSure: false });
    const turned = doubtful.withTurn('black').toggleCastling(a8).turnAround();
    expect(shown(turned)).toBe('R2K3R/8/8/3Pp3/8/8/8/3k4 b');
    expect(unsure(turned)).toBe('a4 d5 e5');
    // Whoever turns it around has looked at that.
    expect(turned.doubt('black')).toBe(a4);
    expect(turned.castling.isEmpty()).toBe(true);
    expect(shown(turned.turnAround())).toBe('4k3/8/8/8/3pP3/8/8/R3K2R b');
  });

  test.each([
    ['one side is in check, so it is its turn', '4k3/8/8/8/8/8/4R3/4K3', 'black'],
    ['nobody is in check', '4k3/8/8/8/8/8/3R4/4K3', undefined],
    ['both are in check, which cannot be', '4k3/8/8/8/8/8/3nR3/r3K3', undefined],
    ['there is only one king', '8/8/8/8/8/8/4r3/4K3', 'white'],
  ])('%s: %s', (_, position, turn) => {
    const { board } = parseFen(`${position} w`).unwrap();
    expect(Draft.of({ board }).turn).toBe(turn);
  });

  test('whoever has said who is to move is right, whatever the check says', () => {
    const [e1, d2, e2] = [4, 11, 12];
    const { board } = parseFen('4k3/8/8/8/8/8/4R3/4K3 w').unwrap();
    const checked = Draft.of({ board });
    expect(checked.move(e2, d2).turn).toBeUndefined();
    expect(checked.withTurn('white').turn).toBe('white');
    expect(checked.withTurn('white').flaw?.kind).toBe('inCheck');
    expect(checked.withTurn('black').remove(e1).turn).toBe('black');
  });
});

describe('the position that comes out of it', () => {
  const draft = draftOf('r3k2r/8/8/8/8/8/8/R3K2R b');
  const [e1, f1, h1, h2, a8] = [4, 5, 7, 15, 56];
  const fen = (made: Draft) => makeFen(made.position()!.toSetup());

  test('nobody can castle unless somebody says so', () => {
    expect(fen(draft)).toBe('r3k2r/8/8/8/8/8/8/R3K2R b - - 0 1');
    const said = draft.toggleCastling(h1).toggleCastling(a8);
    expect(fen(said)).toBe('r3k2r/8/8/8/8/8/8/R3K2R b Kq - 0 1');
    expect(fen(said.toggleCastling(h1))).toBe('r3k2r/8/8/8/8/8/8/R3K2R b q - 0 1');
  });

  test('that counts as long as king and rook stand where they began, whatever else changes', () => {
    const said = draft.toggleCastling(h1);
    const away = said.move(h1, h2).withTurn('white');
    expect(fen(away)).toBe('r3k2r/8/8/8/8/8/7R/R3K3 w - - 0 1');
    expect(fen(away.move(h2, h1))).toBe('r3k2r/8/8/8/8/8/8/R3K2R w K - 0 1');
    // chessops itself would let the king castle from there as well.
    expect(fen(said.move(e1, f1))).toBe('r3k2r/8/8/8/8/8/8/R4K1R b - - 0 1');
  });

  test('whoever starts over has not said anything about it', () => {
    const again = [...draft.board].reduce(
      (made, [square, piece]) => made.put(piece, square),
      draft.toggleCastling(h1).clear(),
    );
    expect(fen(again)).toBe('r3k2r/8/8/8/8/8/8/R3K2R b - - 0 1');
    expect(fen(Draft.start())).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
  });

  test('nothing comes out as long as something is wrong', () => {
    expect(draft.clear().position()).toBeUndefined();
    expect(Draft.of({ board: draft.board }).position()).toBeUndefined();
    // chessops itself would not mind these nine pawns.
    expect(draftOf('4k3/8/8/8/8/P7/PPPPPPPP/4K3 w').position()).toBeUndefined();
  });
});
