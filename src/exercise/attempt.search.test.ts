import { expect, test } from 'vitest';
import { Attempt } from './attempt';
import { arrow, board, follows, fork, move, theirs, watch, wrong } from './attempt.test-support';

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
