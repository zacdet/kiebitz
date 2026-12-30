import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { Line, once } from './line';

/** Plays moves like "e2e4 e7e5" from the start position. */
function lineOf(moves: string): Line {
  return moves.split(' ').reduce((line, uci) => line.play(move(uci)), Line.fromStart());
}

const move = (uci: string) => parseUci(uci) as NormalMove;

const fen = (line: Line) => makeFen(line.position.toSetup());

test('a move leads to the next position', () => {
  expect(fen(lineOf('e2e4'))).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
});

test('a line can start from any position', () => {
  const fenOfPuzzle = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
  const position = Chess.fromSetup(parseFen(fenOfPuzzle).unwrap()).unwrap();
  const line = Line.from(position).play(move('d1d8'));
  expect(line.position.isCheckmate()).toBe(true);
  expect(fen(line.first())).toBe(fenOfPuzzle);

  position.play(move('g1f1'));
  expect(fen(line.first()), 'the line keeps its own copy').toBe(fenOfPuzzle);
});

test('a move against the rules changes nothing', () => {
  const line = lineOf('e2e4 e7e5');
  expect(line.play(move('e4e5'))).toBe(line);
  expect(line.play(move('d7d5')), 'it is not Black’s turn').toBe(line);
});

test('castling moves the king two squares and brings the rook across', () => {
  expect(fen(lineOf('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1'))).toBe(
    'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4',
  );
});

test('en passant removes the pawn that was passed', () => {
  expect(fen(lineOf('e2e4 g8f6 e4e5 d7d5 e5d6'))).toBe(
    'rnbqkb1r/ppp1pppp/3P1n2/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3',
  );
});

test('a pawn on the last rank becomes the chosen piece, and without a choice stays where it is', () => {
  const line = lineOf('a2a4 b7b5 a4b5 a7a6 b5a6 g8f6 a6a7 f6g8');
  expect(line.play(move('a7b8'))).toBe(line);
  expect(fen(line.play(move('a7b8n')))).toBe(
    'rNbqkbnr/2pppppp/8/8/8/8/1PPPPPPP/RNBQKBNR b KQkq - 0 5',
  );
});

test('a line tells after how many moves it leaves another one', () => {
  const line = lineOf('e2e4 e7e5 g1f3');
  expect(lineOf('d2d4').partingFrom(line)).toBe(0);
  expect(lineOf('e2e4 e7e5 f1c4').partingFrom(line)).toBe(2);
  expect(lineOf('e2e4 e7e5 g1f3 b8c6').partingFrom(line), 'the other one ends there').toBe(3);
  // Neither of the two boards matters for that.
  expect(lineOf('e2e4 e7e5').first().partingFrom(line.first()), 'it never does').toBe(2);
});

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const afterE4E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

test('back and forward go one move, first and last go all the way', () => {
  const line = lineOf('e2e4 e7e5');
  expect(fen(line.back())).toBe(afterE4);
  expect(fen(line.back().forward())).toBe(afterE4E5);
  expect(fen(line.first())).toBe(start);
  expect(fen(line.first().last())).toBe(afterE4E5);
});

test('there is nothing before the first and after the last position', () => {
  const line = lineOf('e2e4 e7e5');
  expect(fen(line.first().back())).toBe(start);
  expect(fen(line.forward())).toBe(afterE4E5);
});

test('another move from an earlier position replaces the rest of the line', () => {
  const line = lineOf('e2e4 e7e5').first().play(move('d2d4'));
  expect(fen(line)).toBe('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1');
  expect(line.last()).toBe(line);
  expect(fen(line.back())).toBe(start);
});

test('the same move again keeps the rest of the line', () => {
  const castled = lineOf('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6');
  const beforeCastling = castled.back().back();
  expect(beforeCastling.play(move('e1g1')).last().position).toBe(castled.position);
  expect(
    beforeCastling.play(move('e1h1')).last().position,
    'the king dropped on the rook castles as well',
  ).toBe(castled.position);
});

test('without its rest, a line ends with the position on the board', () => {
  const line = lineOf('e2e4 e7e5 g1f3').at(1);
  const cut = line.withoutRest();
  expect(fen(cut)).toBe(afterE4);
  expect(cut.last()).toBe(cut);
  expect(fen(cut.back())).toBe(start);
  expect(line.last().ply, 'the line itself stays as it is').toBe(3);
});

test('knows the move that led to the position on the board', () => {
  const line = lineOf('e2e4 e7e5');
  expect(line.lastMove).toEqual(move('e7e5'));
  expect(line.back().lastMove).toEqual(move('e2e4'));
  expect(line.first().lastMove).toBeUndefined();
});

test('a line can go on with other moves, while the board stays where it is', () => {
  const opened = lineOf('e2e4 e7e5 g1f3').back();
  const quiet = opened.followedBy(['b1c3', 'g8f6'].map(move));
  expect(quiet.position).toBe(opened.position);
  expect(quiet.rest.map(makeUci)).toEqual(['b1c3', 'g8f6']);

  const longer = opened.first().followedBy(['e2e4', 'e7e5', 'g1f3', 'b8c6'].map(move));
  expect(longer.rest).toHaveLength(4);
  expect(longer.at(2).position, 'it keeps what it has in common').toBe(opened.position);
  expect(longer.last().rest).toEqual([]);
});

test('the board can go to any point in the line, and nowhere else', () => {
  const line = lineOf('e2e4 e7e5 g1f3');
  expect(line.at(1).lastMove).toEqual(move('e2e4'));
  expect(line.at(1).at(3).lastMove).toEqual(move('g1f3'));
  for (const ply of [-1, 3, 4]) expect(line.at(ply)).toBe(line);
});

test('what there is to say about a point in a line is worked out only once', () => {
  let times = 0;
  const count = once((line) => `${++times}: ${line.ply}`);
  const line = lineOf('e2e4 e7e5');
  expect(count(line)).toBe('1: 2');
  expect(count(line)).toBe('1: 2');
  expect(count(line.back()), 'another point').toBe('2: 1');
  expect(count(line.first().last()), 'the same point, on another way').toBe('1: 2');
  // Whether a position has come up before depends on the moves, and two lines can lead to the same one.
  expect(count(lineOf('e2e4 e7e5')), 'another line').toBe('3: 2');
});

test('that nothing is to be said is worked out only once as well', () => {
  let times = 0;
  const count = once(() => void times++);
  const line = lineOf('e2e4');
  expect([count(line), count(line)]).toEqual([undefined, undefined]);
  expect(times).toBe(1);
});
