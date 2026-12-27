import { makeBoardFen } from 'chessops/fen';
import type { NormalMove, SquareName } from 'chessops/types';
import { parseSquare, parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { Attempt } from './attempt';

const move = (uci: string) => parseUci(uci) as NormalMove;

const board = (attempt: Attempt) => makeBoardFen(attempt.line.position.board);

/** https://lichess.org/training/0000D: Black wins a rook in two moves. */
const winsRook = {
  fen: '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
  moves: ['d3d6', 'f8d8', 'd6d8', 'f6d8'],
  area: 'tactics' as const,
  themes: [],
};
const before = '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1';
const afterOpponent = '5rk1/1p3ppp/pq1Q1b2/8/8/1P3N2/P4PPP/3R2K1';

test('the opponent moves first, then it is the player’s turn', () => {
  const start = Attempt.at(winsRook);
  expect(start.player).toBe('black');
  expect(board(start)).toBe(before);
  expect(start.phase).toBe('opponent');
  expect(start.canMove).toBe(false);

  const ready = start.proceed();
  expect(board(ready)).toBe(afterOpponent);
  expect(ready.phase).toBe('player');
  expect(ready.canMove).toBe(true);
  expect(ready.proceed(), 'nothing happens until the player moves').toBe(ready);
});

const ready = (puzzle: Parameters<typeof Attempt.at>[0]) => Attempt.at(puzzle).proceed();
const square = (name: SquareName) => parseSquare(name);

test('a right move is ticked and answered, until the puzzle is solved', () => {
  const first = ready(winsRook).play(move('f8d8'));
  expect(board(first)).toBe('3r2k1/1p3ppp/pq1Q1b2/8/8/1P3N2/P4PPP/3R2K1');
  expect(first.marks).toEqual([{ kind: 'right', square: square('d8') }]);
  expect(first.phase).toBe('opponent');
  expect(first.solved).toBeUndefined();

  const answered = first.proceed();
  expect(board(answered)).toBe('3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1');
  expect(answered.marks).toEqual([]);
  expect(answered.canMove).toBe(true);

  const second = answered.play(move('f6d8'));
  expect(board(second)).toBe('3b2k1/1p3ppp/pq6/8/8/1P3N2/P4PPP/3R2K1');
  expect(second.marks).toEqual([{ kind: 'right', square: square('d8') }]);
  expect(second.solved).toBe(true);
  expect(second.canMove).toBe(false);
});

test('a wrong move is crossed out, and the puzzle is not solved', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  expect(board(failed)).toBe('3b1rk1/1p3ppp/pq1Q4/8/8/1P3N2/P4PPP/3R2K1');
  expect(failed.marks).toEqual([{ kind: 'wrong', square: square('d8') }]);
  expect(failed.solved).toBe(false);
  expect(failed.canMove).toBe(false);
});

test('a puzzle can also begin with the player’s move', () => {
  // The move that gives mate, without the one before it
  const start = Attempt.at({
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    moves: ['a1a8'],
    area: 'tactics',
    themes: [],
  });
  expect(start.player).toBe('white');
  expect(start.canMove).toBe(true);
  expect(start.proceed(), 'the player begins').toBe(start);

  const failed = start.play(move('a1a7'));
  expect(failed.solved).toBe(false);
  for (const over of [failed, start.play(move('a1a8'))]) {
    expect(watch(over).map(shown)).toEqual([
      { board: '6k1/5ppp/8/8/8/8/5PPP/R5K1', marks: [arrow('a1', 'a8')] },
      {
        board: 'R5k1/5ppp/8/8/8/8/5PPP/6K1',
        marks: [arrow('a8', 'g8'), circle('g8')],
      },
    ]);
  }
});

test('a move against the rules, or out of turn, does not count', () => {
  const start = Attempt.at(winsRook);
  expect(start.play(move('d3h7')), 'the opponent’s piece').toBe(start);
  const mine = start.proceed();
  expect(mine.play(move('f8f5')), 'through the own pawn').toBe(mine);
  const over = mine.play(move('f6d8'));
  expect(over.play(move('d6d8')), 'it is over').toBe(over);
});

/** Both rooks can give mate on the last rank. The solution names only one of them. */
const twoMates = {
  fen: '6k1/3n1ppp/8/8/8/8/5PPP/RR4K1 b - - 0 1',
  moves: ['d7c5', 'a1a8'],
  area: 'tactics' as const,
  themes: [],
};

test('any mate solves the puzzle, not only the one in the solution', () => {
  const other = ready(twoMates).play(move('b1b8'));
  expect(other.solved).toBe(true);
  expect(other.marks).toEqual([{ kind: 'right', square: square('b8') }]);
  expect(ready(twoMates).play(move('b1b7')).solved, 'no mate').toBe(false);
});

test('a mate also counts where the solution takes longer', () => {
  const detour = { ...twoMates, moves: ['d7c5', 'g2g3', 'h7h6', 'a1a8'] };
  expect(ready(detour).play(move('b1b8')).solved).toBe(true);
});

/** https://lichess.org/training/0I4Q7: White castles with a check. Lichess writes that as e1c1. */
const castles = {
  fen: 'r1bkr3/p4ppp/2p5/8/8/2P5/P3BPPP/R3K2R b KQ - 2 15',
  moves: ['c8a6', 'e1c1', 'd8c7', 'e2a6'],
  area: 'tactics' as const,
  themes: [],
};

test.each([
  ['the king goes two squares', castles.moves, 'e1c1'],
  ['the king goes onto the rook', castles.moves, 'e1a1'],
  ['the solution has the king go onto the rook', ['c8a6', 'e1a1', 'd8c7', 'e2a6'], 'e1c1'],
])('castling is the same move, however it is written: %s', (_, moves, played) => {
  const castled = ready({ ...castles, moves }).play(move(played));
  expect(board(castled)).toBe('r2kr3/p4ppp/b1p5/8/8/2P5/P3BPPP/2KR3R');
  expect(castled.marks, 'where the king ends up').toEqual([
    { kind: 'right', square: square('c1') },
  ]);
  expect(castled.proceed().play(move('e2a6')).solved).toBe(true);
});

test('the opponent can castle as well', () => {
  const answered = ready({
    fen: 'r3k2r/pppppp1p/6p1/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1',
    moves: ['a7a6', 'a2a3', 'e8g8', 'b2b3'],
    area: 'tactics',
    themes: [],
  });
  expect(board(answered.play(move('a2a3')).proceed())).toBe(
    'r4rk1/1ppppp1p/p5p1/8/8/P7/1PPPPPPP/RNBQKBNR',
  );
});

test('a pawn has to become the piece from the solution', () => {
  const promotes = {
    fen: '8/P6k/8/8/8/8/1r5P/7K b - - 0 1',
    moves: ['b2h2', 'h1h2', 'h7g7', 'a7a8q'],
    area: 'tactics' as const,
    themes: [],
  };
  const last = ready(promotes).play(move('h1h2')).proceed();
  expect(last.play(move('a7a8r')).solved).toBe(false);
  expect(last.play(move('a7a8q')).solved).toBe(true);
});

/** What happens without the player, up to the point where it is up to them. */
function watch(attempt: Attempt): Attempt[] {
  const next = attempt.proceed();
  return next === attempt ? [] : [next, ...watch(next)];
}

const shown = (attempt: Attempt) => ({ board: board(attempt), marks: attempt.marks });

const arrow = (from: SquareName, to: SquareName) => ({
  kind: 'arrow',
  from: square(from),
  to: square(to),
});
/** What the opponent does has another colour. */
const theirs = (from: SquareName, to: SquareName) => ({ ...arrow(from, to), theirs: true });
const circle = (name: SquareName) => ({ kind: 'circle', square: square(name) });

test('after a solved puzzle the board plays the whole solution, with an arrow for every move', () => {
  const solved = ready(winsRook).play(move('f8d8')).proceed().play(move('f6d8'));
  const steps = watch(solved);
  expect(steps.map(shown)).toEqual([
    { board: afterOpponent, marks: [arrow('f8', 'd8')] },
    { board: '3r2k1/1p3ppp/pq1Q1b2/8/8/1P3N2/P4PPP/3R2K1', marks: [theirs('d6', 'd8')] },
    { board: '3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1', marks: [arrow('f6', 'd8')] },
    { board: '3b2k1/1p3ppp/pq6/8/8/1P3N2/P4PPP/3R2K1', marks: [] },
  ]);
  expect(steps.every(({ solved, canMove }) => solved === true && !canMove)).toBe(true);
});

test('after a wrong move the solution goes on from the position before it', () => {
  const failed = ready(winsRook).play(move('f8d8')).proceed().play(move('b6d8'));
  expect(failed.solved).toBe(false);
  const steps = watch(failed);
  expect(steps.map(shown)).toEqual([
    { board: '3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1', marks: [arrow('f6', 'd8')] },
    { board: '3b2k1/1p3ppp/pq6/8/8/1P3N2/P4PPP/3R2K1', marks: [] },
  ]);
  expect(steps.every(({ solved, canMove }) => solved === false && !canMove)).toBe(true);
});

test('after another mate the board plays the mate from the solution', () => {
  expect(watch(ready(twoMates).play(move('b1b8'))).map(shown)).toEqual([
    { board: '6k1/5ppp/8/2n5/8/8/5PPP/RR4K1', marks: [arrow('a1', 'a8')] },
    {
      board: 'R5k1/5ppp/8/2n5/8/8/5PPP/1R4K1',
      marks: [arrow('a8', 'g8'), circle('g8')],
    },
  ]);
});

/** https://lichess.org/training/y0Utw: Black wins the queen with a fork. */
const fork = {
  fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
  moves: ['a5c6', 'f4e2', 'g1h2', 'e2g3'],
  area: 'tactics' as const,
  themes: ['fork', 'short'],
};
const forked = [arrow('e2', 'g1'), arrow('e2', 'g3'), circle('g3')];

test('the solution shows why it works, at the point where one can see it', () => {
  const solved = ready(fork).play(move('f4e2')).proceed().play(move('e2g3'));
  const steps = watch(solved);
  expect(steps.map(({ marks }) => marks)).toEqual([
    [arrow('f4', 'e2')],
    forked,
    [arrow('e2', 'g3')],
    [],
  ]);
  expect(steps.map(({ motif }) => motif?.kind)).toEqual([undefined, 'fork', undefined, undefined]);
});

test('what it brings is said from the start of the solution, the motif from where one can see it', () => {
  const solved = ready(fork).play(move('f4e2')).proceed().play(move('e2g3'));
  for (const attempt of [Attempt.at(fork), ready(fork), solved]) {
    expect(attempt.why).toBeUndefined();
  }
  const steps = watch(solved);
  const [start, forks] = steps;
  for (const attempt of [start!, forks!.browse(forks!.line.back())]) {
    expect(attempt.why).toEqual({ gain: 'material' });
  }
  for (const attempt of [...steps.slice(1), start!.browse(start!.line.last())]) {
    expect(attempt.why).toMatchObject({ gain: 'material', motif: { kind: 'fork' } });
  }
});

test('after a wrong move the solution begins no later than where one can see why it works', () => {
  const failed = ready(fork).play(move('f4e2')).proceed().play(move('e2d4'));
  expect(watch(failed).map(({ marks }) => marks)).toEqual([forked, [arrow('e2', 'g3')], []]);
});

test('a strategy puzzle shows the better move and its theme, but no reason', () => {
  // The fork is there, but the collection only says what the puzzle is about.
  const start = Attempt.at({
    fen: '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1 b - - 1 31',
    moves: ['f4e2'],
    area: 'strategy',
    themes: ['kingSafety'],
  });
  const steps = watch(start.play(move('f4h5')));
  expect(steps.map(({ marks }) => marks)).toEqual([[arrow('f4', 'e2')], []]);
  expect(steps.map(({ why }) => why)).toEqual([{ theme: 'kingSafety' }, { theme: 'kingSafety' }]);
});

test('the arrow for castling ends where the king ends up', () => {
  const [start] = watch(ready(castles).play(move('a2a3')));
  expect(start!.marks).toEqual([arrow('e1', 'c1')]);
});

test('the player can look back while solving, and moves only in the latest position', () => {
  const latest = ready(winsRook);
  const earlier = latest.browse(latest.line.back());
  expect(board(earlier)).toBe(before);
  expect(earlier.canMove).toBe(false);
  expect(earlier.play(move('d3d6')), 'the opponent’s move').toBe(earlier);
  expect(earlier.proceed(), 'the solution stays hidden').toBe(earlier);
  expect(earlier.marks).toEqual([]);

  const back = earlier.browse(earlier.line.forward());
  expect(back.canMove).toBe(true);
  expect(back.play(move('f8d8')).marks).toEqual([{ kind: 'right', square: square('d8') }]);
});

test('the opponent answers in the latest position, wherever the player is looking', () => {
  const played = ready(winsRook).play(move('f8d8'));
  const earlier = played.browse(played.line.first());
  expect(earlier.marks, 'the tick belongs to the latest position').toEqual([]);
  expect(board(earlier.proceed())).toBe('3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1');
});

test('the solution stops where the player starts to browse', () => {
  const [start] = watch(ready(winsRook).play(move('f6d8')));
  const forward = start!.browse(start!.line.forward());
  expect(shown(forward)).toEqual({
    board: '3r2k1/1p3ppp/pq1Q1b2/8/8/1P3N2/P4PPP/3R2K1',
    marks: [theirs('d6', 'd8')],
  });
  expect(watch(forward)).toEqual([]);

  const first = forward.browse(forward.line.first());
  expect(shown(first)).toEqual({ board: before, marks: [theirs('d3', 'd6')] });
  expect(shown(first.browse(first.line.last())).marks).toEqual([]);
});

test('from the last move the player goes back into the solution', () => {
  const failed = ready(winsRook).play(move('f8d8')).proceed().play(move('b6d8'));
  const back = failed.browse(failed.line.back());
  expect(shown(back)).toEqual({
    board: '3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1',
    marks: [arrow('f6', 'd8')],
  });
  expect(back.solved).toBe(false);
  expect(watch(back)).toEqual([]);
  expect(shown(failed.browse(failed.line.first()))).toEqual({
    board: before,
    marks: [theirs('d3', 'd6')],
  });

  const solved = ready(winsRook).play(move('f8d8')).proceed().play(move('f6d8'));
  expect(shown(solved.browse(solved.line.back()))).toEqual(shown(back));
});

test('nothing changes where there is nothing to browse', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  for (const attempt of [Attempt.at(winsRook), ready(winsRook), failed, ...watch(failed)]) {
    expect(attempt.browse(attempt.line)).toBe(attempt);
  }
});

test('the solution waits for the player, but the opponent does not', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  for (const attempt of [failed, failed.proceed()]) {
    const waiting = attempt.stop();
    expect(shown(waiting)).toEqual(shown(attempt));
    expect(watch(waiting)).toEqual([]);
  }
  const played = ready(winsRook).play(move('f8d8'));
  expect(board(played.stop().proceed())).toBe('3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1');
});
