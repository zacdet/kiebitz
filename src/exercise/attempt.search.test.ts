import { describe, expect, test } from 'vitest';
import { Attempt } from './attempt';
import {
  arrow,
  board,
  circle,
  follows,
  fork,
  move,
  rest,
  right,
  theirs,
  twoMates,
  watch,
  wrong,
} from './attempt.test-support';

// How it goes in every round but the test, and with single puzzles: after a wrong move the player
// searches on. `attempt.test.ts` is about the test, where the solution comes by itself.

const ready = (puzzle: Parameters<typeof Attempt.at>[0]) =>
  Attempt.at(puzzle, undefined, 'search').proceed();

/** The fork: before it, with the knight at the edge instead, and after the reply to that. */
const beforeFork = '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1';
const knightAtEdge = '4r3/2p3k1/p1Nppqpp/1p5n/2P1p3/PP4QP/5PP1/3R1RK1';
const afterReply = '4r3/2p3k1/p1Nppqpp/1p5n/2P1p1Q1/PP5P/5PP1/3R1RK1';

test('after the reply to a wrong move the board goes back, and the player tries again', () => {
  const failed = ready(fork).play(move('f4h5'));
  expect(failed.marks).toEqual([wrong('h5')]);
  expect(failed.solved).toBe(false);

  const steps = watch(failed.answer(follows(failed, 'g3g4', 'worse', true)));
  expect(steps.map((step) => ({ board: board(step), marks: step.marks }))).toEqual([
    { board: knightAtEdge, marks: [theirs('g3', 'g4')] },
    { board: afterReply, marks: [] },
    { board: beforeFork, marks: [] },
  ]);
  expect(steps.map(({ canMove }) => canMove)).toEqual([false, false, true]);
  expect(steps.at(-1)!.play(move('f4d3')).marks).toEqual([wrong('d3')]);
});

/** The knight has gone to the edge, the engine has answered, and the player searches on. */
const searching = () => {
  const failed = ready(fork).play(move('f4h5'));
  return rest(failed.answer(follows(failed, 'g3g4', 'worse', true)));
};

const shown = (attempt: Attempt) => ({ board: board(attempt), marks: attempt.marks });

test('the way forward shows the own move and the reply again, never the solution', () => {
  const start = searching();
  const own = start.browse(start.line.forward());
  expect(shown(own)).toEqual({ board: knightAtEdge, marks: [theirs('g3', 'g4')] });
  expect(own.shows).toBe('reply');
  expect(own.proceed(), 'whoever browses is not interrupted').toBe(own);

  const replied = own.browse(own.line.forward());
  expect(shown(replied)).toEqual({ board: afterReply, marks: [] });
  expect(replied.cost).toBe('worse');
  // There is nothing more to see, so the way leads back to where the player searches.
  const again = replied.browse(replied.onward!);
  expect(shown(again)).toEqual({ board: beforeFork, marks: [] });
  expect(again.canMove).toBe(true);
  expect(again.cost).toBeUndefined();
});

test('from the own move and from the reply, the way back leads to where the player searches', () => {
  const start = searching();
  const end = start.browse(start.line.last());
  expect(board(end)).toBe(afterReply);
  const own = end.browse(end.line.back());
  const back = own.browse(own.line.back());
  expect(shown(back)).toEqual({ board: beforeFork, marks: [] });
  expect(back.canMove).toBe(true);

  const first = end.browse(end.line.first());
  expect(board(first)).toBe('4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1');
  expect(first.canMove, 'the opponent has not moved yet').toBe(false);
  expect(first.play(move('a5c6'))).toBe(first);
  expect(first.browse(first.line.forward()).canMove).toBe(true);
});

test('whoever browses can still move, and then it goes on by itself again', () => {
  const start = searching();
  const end = start.browse(start.line.last());
  const found = end.browse(end.onward!).play(move('f4e2'));
  expect(found.marks).toContainEqual(right('e2'));
  expect(board(found.proceed()), 'the opponent answers').toBe(
    '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
  );
});

test('every other wrong move gets a reply of its own, and the result stays what it was', () => {
  const other = searching().play(move('f4d3'));
  expect(other.marks).toEqual([wrong('d3')]);
  expect(other.question!.wrong.lastMove).toEqual(move('f4d3'));

  const steps = watch(other.answer(follows(other, 'd1d3 e4d3', 'material', false)));
  expect(steps.map(shown)).toEqual([
    { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP1n2QP/5PP1/3R1RK1', marks: [theirs('d1', 'd3')] },
    { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP1R2QP/5PP1/5RK1', marks: [arrow('e4', 'd3')] },
    { board: '4r3/2p3k1/p1Nppqpp/1p6/2P5/PP1p2QP/5PP1/5RK1', marks: [] },
    { board: beforeFork, marks: [] },
  ]);
  expect(steps[1]!.cost).toBe('material');
  const again = steps.at(-1)!;
  expect(again.canMove).toBe(true);
  expect(board(again.browse(again.line.forward())), 'the last wrong move').toBe(
    '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP1n2QP/5PP1/3R1RK1',
  );
  for (const attempt of [other, ...steps, again.play(move('f4e2'))]) {
    expect(attempt.solved).toBe(false);
    expect(attempt.wrongMove).toEqual({ ply: 1, move: 'f4h5' });
  }
});

test('the same wrong move gets the same reply, and the engine does not start again', () => {
  const failed = ready(fork).play(move('f4h5'));
  const answered = failed.answer(follows(failed, 'g3g4', 'worse', true));
  const same = rest(answered).play(move('f4h5'));
  expect(shown(same)).toEqual(shown(failed));
  expect(same.question).toBeUndefined();
  expect(watch(same).map(shown)).toEqual(watch(answered).map(shown));

  // It is not certain yet whether the reason stands, so the engine is still at it.
  const open = rest(failed.answer(follows(failed, 'g3g4', 'worse')));
  expect(open.question).toBe(failed.question);
  expect(open.play(move('f4h5')).question).toBe(failed.question);
});

test('if the reply takes too long, the player searches on, and finds it there later', () => {
  const failed = ready(fork).play(move('f4h5'));
  const waiting = failed.proceed();
  expect(waiting.pause).toBe('waiting');
  const start = waiting.proceed();
  expect(shown(start)).toEqual({ board: beforeFork, marks: [] });
  expect(start.canMove).toBe(true);
  expect(start.question, 'the engine goes on').toBe(failed.question);

  // Until then, there is only the own move.
  const own = start.browse(start.line.forward());
  expect(shown(own)).toEqual({ board: knightAtEdge, marks: [wrong('h5')] });
  expect(own.shows).toBeUndefined();
  expect(own.cost).toBeUndefined();
  expect(shown(own.browse(own.line.back()))).toEqual(shown(start));

  const late = start.answer(follows(failed, 'g3g4', 'worse', true));
  expect(shown(late), 'nobody takes the board away from the player').toEqual(shown(start));
  expect(late.line.position, 'nor what they have drawn').toBe(start.line.position);
  expect(late.canMove).toBe(true);
  const reply = late.browse(late.line.forward());
  expect(shown(reply)).toEqual({ board: knightAtEdge, marks: [theirs('g3', 'g4')] });

  const first = start.browse(start.line.first()).answer(follows(failed, 'g3g4', 'worse', true));
  expect(board(first.browse(first.line.last())), 'wherever they are looking').toBe(afterReply);
});

test('without the engine, the player searches on at once', () => {
  const failed = ready(fork).play(move('f4h5'));
  for (const start of [failed.answer().proceed(), failed.proceed().answer()]) {
    expect(shown(start)).toEqual({ board: beforeFork, marks: [] });
    expect(start.canMove).toBe(true);
    expect(start.question).toBeUndefined();
  }
});

describe('what the player has missed', () => {
  const failed = ready(fork).play(move('f4h5'));
  const says = (attempt: Attempt) => {
    const { reason } = attempt.why ?? {};
    return typeof reason === 'string' ? reason : reason?.says;
  };
  const forked = [arrow('e2', 'g1'), arrow('e2', 'g3'), circle('g3')];

  test('is said once they have found the better move, and stays there', () => {
    const start = rest(failed.answer(follows(failed, 'g3g4', 'worse', true)));
    expect(says(start), 'that would give it away').toBeUndefined();

    const found = start.play(move('f4e2'));
    expect(says(found)).toBe('wouldAttackBoth');
    expect(found.marks).toEqual([right('e2'), ...forked]);
    expect(found.pause, 'there is something to read').toBe('reading');

    const next = found.proceed();
    expect(next.canMove).toBe(true);
    expect(next.marks).toEqual([]);
    expect(says(next)).toBe('wouldAttackBoth');
    // It belongs to the better move: before that one is on the board, it is not there.
    const back = next.browse(next.line.back());
    expect(says(back)).toBe('wouldAttackBoth');
    expect(says(back.browse(back.line.back()))).toBeUndefined();
  });

  test('is about the last wrong move at this position', () => {
    const other = rest(failed.answer(follows(failed, 'g3g4', 'worse', true))).play(move('f4d3'));
    const unsure = rest(other.answer(follows(other, 'd1d3 e4d3', 'material', false)));
    const found = unsure.play(move('f4e2'));
    expect(says(found)).toBe('unsure');
    expect(found.marks).toEqual([right('e2')]);
    expect(found.pause, 'nobody needs long for that').toBe('opponent');
  });

  test('waits for the engine if it still looks, and never changes once it is there', () => {
    const certain = follows(failed, 'g3g4', 'worse', true);
    const found = rest(failed.answer({ ...certain, isSure: undefined })).play(move('f4e2'));
    expect(says(found)).toBeUndefined();
    expect(found.marks).toEqual([right('e2')]);
    expect(found.pause).toBe('deciding');

    const sure = found.answer(certain);
    expect(says(sure)).toBe('wouldAttackBoth');
    expect(sure.marks).toEqual([right('e2'), ...forked]);
    expect(sure.pause).toBe('reading');
    expect(sure.question).toBeUndefined();
    expect(shown(sure.proceed()), 'the game goes on from the better move').toEqual(
      shown(found.proceed()),
    );

    // It has taken too long, and the opponent moves.
    const late = found.proceed();
    expect(late.canMove).toBe(true);
    expect(says(late)).toBe('unsure');
    expect(late.question, 'nobody waits for it any more').toBeUndefined();
    expect(says(late.answer(certain))).toBe('unsure');
  });

  test('is certain at once for a mate, whatever the engine finds', () => {
    const missed = ready(twoMates).play(move('b1b7'));
    const found = missed.proceed().proceed().play(move('b1b8'));
    expect(says(found)).toBe('mateAtOnce');
    expect(found.marks).toEqual([right('b8'), circle('g8')]);
    expect(found.pause).toBe('reading');
  });
});
