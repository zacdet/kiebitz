import { makeBoardFen } from 'chessops/fen';
import type { NormalMove, SquareName } from 'chessops/types';
import { parseSquare, parseUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { Cost } from '../why/aftermath';
import type { Answer } from '../why/ask';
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

  const failed = start.play(move('a1a7')).answer();
  expect(failed.solved).toBe(false);
  for (const over of [failed, start.play(move('a1a8'))]) {
    const [first, last] = watch(over);
    expect(board(first!)).toBe('6k1/5ppp/8/8/8/8/5PPP/R5K1');
    expect(first!.marks).toContainEqual(arrow('a1', 'a8'));
    expect(shown(last!)).toEqual({
      board: 'R5k1/5ppp/8/8/8/8/5PPP/6K1',
      marks: [arrow('a8', 'g8'), circle('g8')],
    });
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
  const failed = ready(winsRook).play(move('f8d8')).proceed().play(move('b6d8')).answer();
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

test('after a wrong move the board goes back to the position before it, and no further', () => {
  // The knight has already forked king and queen, and now it does not take her.
  const failed = ready(fork).play(move('f4e2')).proceed().play(move('e2d4')).answer();
  expect(watch(failed).map(({ marks }) => marks)).toEqual([[arrow('e2', 'g3')], []]);
});

describe('why the move was wrong', () => {
  const failed = ready(fork).play(move('f4h5'));
  const says = (attempt: Attempt) => {
    const { reason, motif, theme } = attempt.why ?? {};
    return (typeof reason === 'string' ? reason : reason?.says) ?? motif?.says ?? theme;
  };
  /** The engine finds a reply, what the move costs, and whether the reason still stands. */
  const answer = (isSure?: boolean) =>
    failed.answer({ ...follows(failed, 'g3g4', 'worse'), isSure });
  const solution = (attempt: Attempt) => watch(attempt).filter(({ phase }) => phase === 'solution');

  test('is said and shown at the better move, once it is certain', () => {
    const [first, second] = solution(answer(true));
    expect(says(first!)).toBe('wouldAttackBoth');
    expect(first!.marks).toEqual([arrow('f4', 'e2'), ...forked]);
    expect(says(second!), 'here one can see it').toBe('attacksBoth');
    expect(second!.marks).toEqual(forked);
  });

  test('is also there when the player comes back to it by hand', () => {
    const back = watch(answer(true)).find(({ phase }) => phase === 'back')!;
    const forward = back.browse(back.line.forward());
    expect(says(forward)).toBe('attacksBoth');
    expect(says(forward.browse(forward.line.back()))).toBe('wouldAttackBoth');
  });

  test('stays open if the engine contradicts it, does not work, or has not looked twice', () => {
    for (const unsure of [answer(false), answer(), failed.answer(), failed.proceed()]) {
      const [first] = solution(unsure);
      expect(says(first!)).toBe('unsure');
      expect(first!.marks).toEqual([arrow('f4', 'e2')]);
    }
  });

  test('does not change any more once the solution is on the board', () => {
    const open = answer();
    expect(open.question, 'the engine still looks').toBe(failed.question);
    const [first] = solution(open);
    expect(first!.question, 'nobody waits for it any more').toBeUndefined();
    const late = first!.answer({ ...follows(failed, 'g3g4', 'worse'), isSure: true });
    expect(watch(late).map(says)).toEqual(watch(first!).map(says));
    expect(shown(late)).toEqual(shown(first!));

    const browsed = failed.browse(failed.line.back());
    expect(says(browsed)).toBe('unsure');
    expect(says(browsed.answer({ ...follows(failed, 'g3g4', 'worse'), isSure: true }))).toBe(
      'unsure',
    );
  });

  test('is certain for a mate, whatever the engine finds', () => {
    const missed = ready(twoMates).play(move('b1b7'));
    for (const attempt of [missed.answer(), missed.proceed()]) {
      const [first] = solution(attempt);
      expect(says(first!)).toBe('mateAtOnce');
      expect(first!.marks).toEqual([arrow('a1', 'a8'), circle('g8')]);
    }
  });

  test('or else is at least that the opponent gives mate, if the move costs that', () => {
    const costs = (cost?: Cost, isSure = false) =>
      solution(failed.answer({ ...follows(failed, 'g3g4', cost), isSure }))[0]!;
    expect(says(costs('mate'))).toBe('opponentMates');
    expect(costs('mate').marks, 'only the better move').toEqual([arrow('f4', 'e2')]);
    for (const cost of ['material', 'missed', 'worse', undefined] as const) {
      expect(says(costs(cost)), cost).toBe('unsure');
    }

    expect(says(costs('mate', true)), 'what is certain matters more').toBe('wouldAttackBoth');
    const missed = ready(twoMates).play(move('b1b7'));
    const [first] = solution(missed.answer(follows(missed, 'c5b7', 'mate')));
    expect(says(first!), 'and so does the player’s own mate').toBe('mateAtOnce');
  });

  /** https://lichess.org/training/W2kmg: the king leaves his rook without cover. */
  const hangs = {
    fen: '1R6/2pr4/5p2/R1k2r2/1p6/7P/6P1/6K1 b - - 1 44',
    moves: ['c5d6', 'a5f5', 'd7d8', 'b8d8'],
    area: 'tactics' as const,
    themes: ['hangingPiece'],
  };

  test('stays there if the solution shows nothing else later on', () => {
    const missed = ready(hangs).play(move('a5a4'));
    const steps = solution(missed.answer({ ...follows(missed, 'c7c5', 'worse'), isSure: true }));
    expect(steps[0]!.marks).toEqual([arrow('a5', 'f5'), circle('f5')]);
    expect(steps[1]!.marks, 'the rook has already fallen').toEqual([theirs('d7', 'd8')]);
    expect(steps.map(says)).toEqual(Array(4).fill('wasUncovered'));
    const [first] = steps;
    expect(says(first!.browse(first!.line.back())), 'the king still covers it').toBeUndefined();
  });

  test('gives way to what the puzzle is about, if it is open', () => {
    // https://lichess.org/training/18yBn
    const deflection = {
      fen: '8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2Q1P/r4BK1 w - - 9 37',
      moves: ['g1g2', 'a1f1', 'f2f1', 'd3c2'],
      area: 'tactics' as const,
      themes: ['deflection'],
    };
    const missed = ready(deflection).play(move('a1a2'));
    const theme = Array(3).fill('deflection');
    expect(solution(missed.answer()).map(says)).toEqual(['unsure', ...theme]);
    const mated = missed.answer(follows(missed, 'f2a2', 'mate'));
    expect(solution(mated).map(says)).toEqual(['opponentMates', ...theme]);
  });

  test('stays open until one can see why the solution works', () => {
    // https://lichess.org/training/eEjFA: the queen gives herself up, and only then comes the skewer.
    const skewer = {
      fen: 'r3k2r/pp1b1pp1/1q2p2p/3pPn2/1P3B2/P1Q2N2/5PPP/2R2RK1 b kq - 0 16',
      moves: ['a8c8', 'c3c8', 'd7c8', 'c1c8', 'e8d7', 'c8h8'],
      area: 'tactics' as const,
      themes: ['skewer'],
    };
    const steps = solution(ready(skewer).play(move('c1a1')).answer());
    expect(steps.map(says)).toEqual([...Array(3).fill('unsure'), ...Array(3).fill('hasToMove')]);
  });

  test('speaks of the mate only where the player could still avoid it', () => {
    // https://lichess.org/training/Fjwg7: the king steps aside, and only later the bishop pins the queen.
    const laterPin = {
      fen: '3r4/p1p2k2/b1p2pRQ/1p6/1P1qN3/5BK1/P1P4P/3r4 b - - 5 30',
      moves: ['d4g1', 'g3f4', 'g1g6', 'f3h5', 'g6h5', 'h6h5'],
      area: 'tactics' as const,
      themes: ['pin'],
    };
    const missed = ready(laterPin).play(move('g3h4'));
    const steps = solution(missed.answer(follows(missed, 'g1h2', 'mate')));
    const [first, ...later] = steps.map(says);
    expect(first).toBe('opponentMates');
    expect(later).toEqual([undefined, undefined, ...Array(3).fill('cannotLeave')]);
  });

  test('is about what comes after it, not about what the player has already found', () => {
    // https://lichess.org/training/RYTcL: the king has taken the queen, now the knight forks.
    const laterFork = {
      fen: 'r3k2r/pppb1ppp/4p3/8/Q2nq3/P4P2/1P2N1PP/R3KB1R w KQkq - 0 13',
      moves: ['a4d7', 'e8d7', 'f3e4', 'd4c2', 'e1d2', 'c2a1'],
      area: 'tactics' as const,
      themes: ['fork'],
    };
    const missed = ready(laterFork).play(move('e8d7')).proceed().play(move('d4e2'));
    const steps = solution(missed.answer());
    expect(steps.map(says)).toEqual(['unsure', ...Array(3).fill('attacksBoth')]);
  });

  test('takes time to read, but not if there is none', () => {
    const pauses = (attempt: Attempt) => solution(attempt).map(({ pause }) => pause);
    expect(pauses(answer(true))).toEqual(['reading', 'reading', 'solution', 'solution']);
    expect(pauses(answer(false))).toEqual(['solution', 'reading', 'solution', 'solution']);
    const mated = failed.answer(follows(failed, 'g3g4', 'mate'));
    expect(pauses(mated)).toEqual(['reading', 'reading', 'solution', 'solution']);
  });
});

test('a strategy puzzle shows the better move and its theme, but no reason', () => {
  // The fork is there, but the collection only says what the puzzle is about.
  const start = Attempt.at({
    fen: '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1 b - - 1 31',
    moves: ['f4e2'],
    area: 'strategy',
    themes: ['kingSafety'],
  });
  const failed = start.play(move('f4h5'));
  expect(failed.question, 'whether a quiet move loses anything, nobody can say').toBeUndefined();
  const steps = watch(failed);
  expect(steps.map(({ marks }) => marks)).toEqual([[arrow('f4', 'e2')], []]);
  expect(steps.map(({ why }) => why)).toEqual([{ theme: 'kingSafety' }, { theme: 'kingSafety' }]);
});

test('the arrow for castling ends where the king ends up', () => {
  const [start] = watch(ready(castles).play(move('a2a3')).answer());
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
  const [start] = watch(ready(winsRook).play(move('f6d8')).answer());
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
  const failed = ready(winsRook).play(move('f6d8')).answer();
  for (const attempt of [Attempt.at(winsRook), ready(winsRook), failed, ...watch(failed)]) {
    expect(attempt.browse(attempt.line)).toBe(attempt);
  }
});

test('the solution waits for the player, but the opponent does not', () => {
  const failed = ready(winsRook).play(move('f6d8')).answer();
  for (const attempt of [failed, failed.proceed()]) {
    const waiting = attempt.stop();
    expect(shown(waiting)).toEqual(shown(attempt));
    expect(watch(waiting)).toEqual([]);
  }
  const played = ready(winsRook).play(move('f8d8'));
  expect(board(played.stop().proceed())).toBe('3Q2k1/1p3ppp/pq3b2/8/8/1P3N2/P4PPP/3R2K1');
});

/** What the engine says about the wrong move: these moves follow. */
const follows = (failed: Attempt, moves: string, cost?: Cost): Answer => ({
  line: failed.question!.wrong.followedBy(moves.split(' ').map(move)),
  cost,
});

const afterWrongMove = '3b1rk1/1p3ppp/pq1Q4/8/8/1P3N2/P4PPP/3R2K1';
const afterReply = '3b1rk1/1p3ppp/pQ6/8/8/1P3N2/P4PPP/3R2K1';
const afterThat = '5rk1/1p3ppp/pb6/8/8/1P3N2/P4PPP/3R2K1';

test('after a wrong move the board shows the reply, goes back and then plays the solution', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const answered = failed.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  expect(shown(answered), 'the wrong move stays for a moment').toEqual(shown(failed));

  const steps = watch(answered);
  expect(steps.map((step) => ({ phase: step.phase, ...shown(step) })).slice(0, 5)).toEqual([
    { phase: 'reply', board: afterWrongMove, marks: [theirs('d6', 'b6')] },
    { phase: 'reply', board: afterReply, marks: [arrow('d8', 'b6')] },
    { phase: 'reply', board: afterThat, marks: [] },
    { phase: 'back', board: afterOpponent, marks: [] },
    { phase: 'solution', board: afterOpponent, marks: [arrow('f8', 'd8')] },
  ]);
  expect(steps.every(({ solved, canMove }) => solved === false && !canMove)).toBe(true);
});

test('a reply that takes longer is shown as soon as it is there', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const waiting = failed.proceed();
  expect(waiting.phase).toBe('waiting');
  expect(shown(waiting), 'one only sees the wrong move').toEqual(shown(failed));

  const answered = waiting.answer(follows(failed, 'd6b6', 'worse'));
  expect(shown(answered)).toEqual({ board: afterWrongMove, marks: [theirs('d6', 'b6')] });
  expect(watch(answered)[0]!.line.lastMove).toEqual(move('d6b6'));
});

test('without a reply, the solution follows the wrong move', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const solution = { board: afterOpponent, marks: [arrow('f8', 'd8')] };
  expect(shown(failed.answer().proceed()), 'there is none').toEqual(solution);
  expect(shown(failed.proceed().answer()), 'it turns out later that there is none').toEqual(
    solution,
  );
  const tooSlow = failed.proceed().proceed();
  expect(shown(tooSlow), 'it takes too long').toEqual(solution);
  expect(tooSlow.question, 'then the next one will not wait for it').toBe(failed.question);
  const late = tooSlow.answer(follows(failed, 'd6b6'));
  expect(watch(late).map(shown)).toEqual(watch(tooSlow).map(shown));
  expect(late.question).toBeUndefined();
});

test('nothing can follow a stalemate, so the solution does', () => {
  const start = Attempt.at({
    fen: '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1',
    moves: ['g5g7'],
    area: 'endgame',
    themes: [],
  });
  const failed = start.play(move('g5g6'));
  expect(failed.solved).toBe(false);
  expect(failed.question).toBeUndefined();
  expect(watch(failed).map(board)).toEqual(['7k/8/5K2/6Q1/8/8/8/8', '7k/6Q1/5K2/8/8/8/8/8']);
});

test('what the wrong move costs is said once the reply is on the board, and until the solution', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const answered = failed.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  expect(answered.cost).toBeUndefined();
  expect(watch(answered).map(({ phase, cost }) => [phase, cost])).toEqual([
    ['reply', undefined],
    ['reply', 'worse'],
    ['reply', 'worse'],
    ['back', 'worse'],
    ['solution', undefined],
    ['solution', undefined],
    ['solution', undefined],
    ['solution', undefined],
  ]);
});

test('the board shows the reply even before it is known what the wrong move costs', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const answered = failed.answer(follows(failed, 'd6b6 d8b6'));
  expect(answered.question, 'that is still open').toBe(failed.question);
  const [, replied, , back, solution] = watch(answered);
  for (const attempt of [replied!, back!]) {
    expect(attempt.cost).toBeUndefined();
    const known = attempt.answer(follows(failed, 'd6b6 d8b6', 'worse'));
    expect(known.cost).toBe('worse');
    expect(known.line.position, 'what the player has drawn stays').toBe(attempt.line.position);
    expect(known.question).toBeUndefined();

    const unknown = attempt.answer();
    expect(unknown.cost).toBeUndefined();
    expect(unknown.question).toBeUndefined();
    expect(watch(unknown).map(shown)).toEqual(watch(attempt).map(shown));
  }
  const late = solution!.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  expect(shown(late), 'by then nobody wants to know any more').toEqual(shown(solution!));
  expect(late.cost).toBeUndefined();
});

test('if there turns out to be more to show, the board goes on from where it is', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const more = follows(failed, 'd6b6 d8b6', 'missed');
  const [, replied, back] = watch(failed.answer(follows(failed, 'd6b6')));
  expect(shown(replied!)).toEqual({ board: afterReply, marks: [] });
  const known = replied!.answer(more);
  expect(shown(known)).toEqual({ board: afterReply, marks: [arrow('d8', 'b6')] });
  expect(known.line.position, 'what the player has drawn stays').toBe(replied!.line.position);
  expect(watch(known).map(board).slice(0, 2)).toEqual([afterThat, afterOpponent]);

  const wrong = replied!.browse(replied!.line.back()).answer(more);
  expect(shown(wrong)).toEqual({ board: afterWrongMove, marks: [theirs('d6', 'b6')] });
  expect(board(wrong.browse(wrong.line.last()))).toBe(afterThat);

  expect(watch(back!.answer(more)).map(shown), 'it does not go back again').toEqual(
    watch(back!).map(shown),
  );
});

test('only the first move is the reply, the others show how it can go on', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const longer = failed.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  // An arrow is about the move that comes next.
  expect(watch(longer).map(({ shows }) => shows)).toEqual([
    'reply',
    'continuation',
    'continuation',
    ...Array(5).fill(undefined),
  ]);
  const shorter = failed.answer(follows(failed, 'd6b6', 'worse'));
  expect(watch(shorter).map(({ shows }) => shows)).toEqual([
    'reply',
    'reply',
    ...Array(5).fill(undefined),
  ]);
});

test('there is more time where there is something to read, and as much as it needs to appear', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const pauses = (attempt: Attempt) => watch(attempt).map(({ pause }) => pause);
  expect(failed.pause).toBe('over');
  const known = failed.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  expect(pauses(known).slice(0, 5)).toEqual(['reply', 'reading', 'reply', 'back', 'solution']);
  const open = failed.answer(follows(failed, 'd6b6 d8b6'));
  expect(pauses(open).slice(0, 5)).toEqual(['reply', 'waiting', 'reply', 'back', 'solution']);
  expect(pauses(open.answer()).slice(0, 3)).toEqual(['reply', 'reply', 'reply']);

  const forks = watch(ready(fork).play(move('f4h5')).answer());
  expect(forks.map(({ pause }) => pause)).toEqual(['solution', 'reading', 'solution', 'solution']);
});

test('the player can go through the reply by hand, and nothing goes on by itself then', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const answered = failed.answer(follows(failed, 'd6b6 d8b6', 'worse'));
  const replied = answered.browse(answered.line.forward());
  expect(shown(replied)).toEqual({ board: afterReply, marks: [arrow('d8', 'b6')] });
  expect(replied.cost).toBe('worse');
  expect(watch(replied)).toEqual([]);
  expect(shown(answered.browse(answered.line.last()))).toEqual({ board: afterThat, marks: [] });

  const wrong = replied.browse(replied.line.back());
  expect(shown(wrong)).toEqual({ board: afterWrongMove, marks: [theirs('d6', 'b6')] });
  expect(wrong.cost, 'the board does not show the reply any more').toBeUndefined();
  const solution = wrong.browse(wrong.line.back());
  expect(shown(solution)).toEqual({ board: afterOpponent, marks: [arrow('f8', 'd8')] });
  expect(shown(solution.browse(solution.line.forward())).marks).toEqual([theirs('d6', 'd8')]);
  const first = { board: before, marks: [theirs('d3', 'd6')] };
  expect(shown(replied.browse(replied.line.first()))).toEqual(first);
});

test('at the end of the reply the player goes on to where the solution begins', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const more = follows(failed, 'd6b6 d8b6', 'worse');
  const answered = failed.answer(more);
  const end = answered.browse(answered.line.last());
  expect(watch(end), 'whoever reads is not interrupted').toEqual([]);
  const solution = end.browse(end.onward!);
  expect(solution.phase).toBe('solution');
  expect(shown(solution)).toEqual({ board: afterOpponent, marks: [arrow('f8', 'd8')] });
  expect(watch(solution)).toEqual([]);
  expect(shown(solution.browse(solution.line.forward())).marks).toEqual([theirs('d6', 'd8')]);

  // Anywhere else the way forward is along the line.
  expect(failed.onward).toBeUndefined();
  expect(answered.onward).toBeUndefined();
  expect(watch(answered).map(({ onward }) => onward)).toEqual([
    undefined,
    undefined,
    end.onward,
    ...Array(5).fill(undefined),
  ]);

  const open = failed.answer(follows(failed, 'd6b6'));
  const replied = open.browse(open.line.last());
  expect(replied.question, 'it is not known yet what the move costs').toBe(failed.question);
  expect(shown(replied.browse(replied.onward!))).toEqual(shown(solution));
  expect(replied.answer(more).onward, 'by now there is more to see first').toBeUndefined();
});

test('from the position before the wrong move the player goes on into the solution', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  const back = watch(failed.answer(follows(failed, 'd6b6', 'worse'))).find(
    ({ phase }) => phase === 'back',
  )!;
  const solution = back.browse(back.line.forward());
  expect(solution.phase).toBe('solution');
  expect(board(solution)).toBe('3r2k1/1p3ppp/pq1Q1b2/8/8/1P3N2/P4PPP/3R2K1');
  expect(watch(solution)).toEqual([]);
});

test('while the player has a closer look at the wrong move, the reply waits as well', () => {
  const failed = ready(winsRook).play(move('f6d8'));
  for (const attempt of [failed, failed.proceed()]) {
    const stopped = attempt.stop();
    const answered = stopped.answer(follows(failed, 'd6b6', 'worse'));
    expect(shown(answered)).toEqual(shown(failed));
    expect(answered.line.position, 'what the player has drawn stays').toBe(failed.line.position);
    expect(watch(answered)).toEqual([]);
    expect(shown(answered.browse(answered.line.forward())).board).toBe(afterReply);
    expect(watch(stopped.answer())).toEqual([]);
  }
});

test('it knows what the wrong move was, and where in the solution it came', () => {
  expect(ready(winsRook).wrongMove).toBeUndefined();
  expect(ready(winsRook).play(move('f8d8')).wrongMove).toBeUndefined();
  const failed = ready(winsRook).play(move('f8d8')).proceed().play(move('b6d8'));
  expect(failed.wrongMove).toEqual({ ply: 3, move: 'b6d8' });
  const solved = ready(winsRook).play(move('f8d8')).proceed().play(move('f6d8'));
  expect(solved.wrongMove).toBeUndefined();
});

test('it writes the wrong move as everybody else does', () => {
  // Castling is no solution here, and neither is a rook where a queen is needed.
  const other = { ...castles, moves: ['c8a6', 'a1b1'] };
  expect(ready(other).play(move('e1a1')).wrongMove).toEqual({ ply: 1, move: 'e1c1' });
  const promotes = Attempt.at({
    fen: '8/P6k/8/8/8/8/7P/7K w - - 0 1',
    moves: ['a7a8q'],
    area: 'endgame',
    themes: [],
  });
  expect(promotes.play(move('a7a8r')).wrongMove).toEqual({ ply: 0, move: 'a7a8r' });
});
