import { INITIAL_FEN } from 'chessops/fen';
import { describe, expect, test } from 'vitest';
import type { Mark } from '../board/marks';
import { pastBlundersIn, type PastBlunder } from '../game/blunders';
import { begin, kept, looked, play } from '../game/game.test-support';
import type { WrittenFinding } from '../why/cases.test-support';
import type { Lost } from '../why/lost';
import type { Missed } from '../why/reason';
import { Attempt } from './attempt';
import {
  arrow,
  board,
  circle,
  follows,
  move,
  rest,
  right,
  shown,
  square,
  theirs,
  twoMates,
  watch,
  wrong,
} from './attempt.test-support';

// How it goes when a blunder from a game comes again. There is no solution that names every good
// move, so the engine decides. What comes after a wrong move is the same as at a puzzle, and
// `attempt.search.test.ts` is about that.

/** The blunder that White has made with the last of these moves, and what the engine has found. */
const blunderIn = (
  moves: string,
  before: WrittenFinding,
  after: WrittenFinding | undefined,
  start = INITIAL_FEN,
): PastBlunder => {
  const game = looked(play(begin('white', { start }), moves), before, after);
  return pastBlundersIn(kept('a game', game.entries))[0]!;
};

/** White puts a knight where the queen can take it. It is what the real engine finds. */
const knightHangs = blunderIn(
  'e2e4 e7e5 g1f3 b8c6 f3g5',
  { cp: 23, moves: 'd2d4 e5d4 f3d4 g8f6 d4c6 b7c6' },
  { cp: 593, moves: 'd8g5 b1c3 g5d8 c3d5 d7d6 f1c4 g8f6 d5f6' },
);

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
/** Before the last move of the opponent, after it, and with the best move on the board. */
const before = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R';
const toMove = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R';
const best = 'r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R';
/** Another good move, a bad one, and the blunder. */
const bishopOut = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R';
const pawnTaken = 'r1bqkbnr/pppp1ppp/2n5/4N3/4P3/8/PPPP1PPP/RNBQKB1R';
const knightOut = 'r1bqkbnr/pppp1ppp/2n5/4p1N1/4P3/8/PPPP1PPP/RNBQKB1R';

const ready = (blunder = knightHangs) => Attempt.atBlunder(blunder).proceed();

test('the board shows the position before it, with the whole game that has led there', () => {
  const begun = Attempt.atBlunder(knightHangs);
  expect(shown(begun)).toEqual({ board: before, marks: [] });
  expect(begun.canMove, 'the opponent has not moved yet').toBe(false);
  const next = begun.proceed();
  expect(shown(next)).toEqual({ board: toMove, marks: [] });
  expect(next.canMove).toBe(true);
  expect(next.player).toBe('white');
  expect(next.status).toBe('findBetter');
  expect(next.choices, 'nothing to ask for before the first wrong move').toBeUndefined();
  expect(next.line.rest, 'the way forward leads nowhere').toEqual([]);
  expect(board(next.browse(next.line.first()))).toBe(start);
});

test('if it was the first move of the game, the player can move at once', () => {
  const first = blunderIn('f2f3', { cp: 20, moves: 'e2e4 e7e5' }, { cp: 400, moves: 'e7e5' });
  const begun = Attempt.atBlunder(first);
  expect(board(begun)).toBe(start);
  expect(begun.canMove).toBe(true);
  expect(begun.proceed(), 'nobody else moves').toBe(begun);
});

test('the best move is right at once, and then the board shows it from before', () => {
  const found = ready().play(move('d2d4'));
  expect(shown(found)).toEqual({ board: best, marks: [right('d4')] });
  expect(found.solved).toBe(true);
  expect(found.status).toBe('solved');
  expect(watch(found).map(shown)).toEqual([
    { board: toMove, marks: [arrow('d2', 'd4')] },
    { board: best, marks: [] },
  ]);
  expect(rest(found).status).toBe('solution');
});

test('every mate is right at once, also one that the engine did not name', () => {
  // Both rooks can give it on the last rank.
  const rooks = blunderIn(
    'd7c5 a1a7',
    { mate: 1, moves: 'a1a8' },
    { cp: 300, moves: 'h7h6 b1b8' },
    twoMates.fen,
  );
  for (const mate of ['a1a8', 'b1b8']) {
    const found = ready(rooks).play(move(mate));
    expect(found.solved).toBe(true);
    expect(found.status).toBe('solved');
  }
});

test('about any other move the engine has to decide, and nothing counts until then', () => {
  const checked = ready().play(move('f1b5'));
  expect(shown(checked)).toEqual({ board: bishopOut, marks: [] });
  expect(checked.status).toBe('checking');
  expect(checked.solved).toBeUndefined();
  expect(checked.canMove).toBe(false);
  expect(checked.question!.move.lastMove).toEqual(move('f1b5'));
  expect(checked.proceed(), 'it waits for as long as it takes').toBe(checked);
});

test('another good move solves it as well, and the board shows the best one after that', () => {
  const checked = ready().play(move('f1b5'));
  const found = checked.answer({ line: checked.question!.move, isGood: true });
  expect(shown(found)).toEqual({ board: bishopOut, marks: [right('b5')] });
  expect(found.solved).toBe(true);
  expect(found.status).toBe('solved');
  expect(found.wrongMove).toBeUndefined();
  expect(watch(found).map(shown)).toEqual([
    { board: toMove, marks: [arrow('d2', 'd4')] },
    { board: best, marks: [] },
  ]);
});

/** The player takes a pawn that is covered, and the engine has said what follows. */
const failed = (missed?: Missed) => {
  const checked = ready().play(move('f3e5'));
  return checked.answer({ ...follows(checked, 'c6e5 b1c3', 'material', true), missed });
};

test('a move that is not good enough gets its reply, and then the player searches on', () => {
  const again = failed();
  expect(shown(again)).toEqual({ board: pawnTaken, marks: [wrong('e5')] });
  expect(again.solved).toBe(false);
  expect(again.status).toBe('failed');
  expect(again.wrongMove?.move).toBe('f3e5');

  const steps = watch(again);
  expect(steps.map(shown)).toEqual([
    { board: pawnTaken, marks: [theirs('c6', 'e5')] },
    { board: 'r1bqkbnr/pppp1ppp/8/4n3/4P3/8/PPPP1PPP/RNBQKB1R', marks: [arrow('b1', 'c3')] },
    { board: 'r1bqkbnr/pppp1ppp/8/4n3/4P3/2N5/PPPP1PPP/R1BQKB1R', marks: [] },
    { board: toMove, marks: [] },
  ]);
  expect(steps[1]!.cost).toBe('material');
  const searching = steps.at(-1)!;
  expect(searching.canMove).toBe(true);
  expect(searching.status).toBe('findBetter');
  expect(searching.choices).toEqual({ ownMove: true, hint: true, solution: true });
  // It counts for good. But whoever finds a better one is told so.
  const found = searching.play(move('d2d4'));
  expect(found.solved).toBe(false);
  expect(found.status).toBe('found');
  expect(found.wrongMove?.move).toBe('f3e5');
});

test('the engine goes on with the question that it has already begun to answer', () => {
  const checked = ready().play(move('f3e5'));
  const { question } = checked;
  const open = { ...follows(checked, 'c6e5', 'material'), lost: 'open' as const };
  expect(checked.answer(open).question).toBe(question);
  // The same move once more is as wrong as before, and there is nothing more to ask.
  const same = rest(failed()).play(move('f3e5'));
  expect(same.status).toBe('failed');
  expect(same.question).toBeUndefined();
});

test('nobody has to ask what follows the blunder itself, because the game knows it', () => {
  const again = ready().play(move('f3g5'));
  expect(shown(again)).toEqual({ board: knightOut, marks: [wrong('g5')] });
  expect(again.solved).toBe(false);
  expect(again.wrongMove?.move).toBe('f3g5');
  const steps = watch(again);
  expect(shown(steps[0]!)).toEqual({ board: knightOut, marks: [theirs('d8', 'g5')] });
  expect(board(steps[1]!)).toBe('r1b1kbnr/pppp1ppp/2n5/4p1q1/4P3/8/PPPP1PPP/RNBQKB1R');
  expect(steps[1]!.cost).toBe('material');
  expect(rest(again).canMove).toBe(true);
});

describe('why it was wrong', () => {
  /** What there is to say about the better move, and about the blunder. */
  const missed: Missed = {
    kind: 'winning',
    says: 'wouldAttackBoth',
    pieces: ['pawn', 'knight', 'bishop'],
    marks: [circle('e5')],
  };
  const lost: Lost = {
    kind: 'newSquare',
    says: 'newSquare',
    pieces: ['knight'],
    about: square('g5'),
  };

  test('what the player has missed stands at the solution, and not before', () => {
    const found = ready({ ...knightHangs, missed }).play(move('d2d4'));
    expect(found.why, 'the board still shows the move of the player').toBeUndefined();
    const [solution, end] = watch(found);
    expect(shown(solution!)).toEqual({ board: toMove, marks: [arrow('d2', 'd4'), circle('e5')] });
    expect(solution!.why).toEqual({ reason: missed });
    expect(end!.why, 'it stays there').toEqual({ reason: missed });
    expect(end!.browse(end!.line.first()).why, 'long before that it says nothing').toBeUndefined();
  });

  test('what the blunder loses stands next to the reply, and not at the solution again', () => {
    const again = ready({ ...knightHangs, lost, missed }).play(move('f3g5'));
    const steps = watch(again);
    expect(steps[0]!.why).toBeUndefined();
    expect(steps[1]!.why).toEqual({ reason: lost });
    const revealed = rest(again).reveal();
    expect(revealed.why).toEqual({ reason: missed });
    const only = rest(ready({ ...knightHangs, lost }).play(move('f3g5'))).reveal();
    expect(only.why).toBeUndefined();
  });

  /** The queen takes the knight, and from there she attacks a pawn and the king behind it. */
  const pinned: Lost = {
    kind: 'theirMotif',
    says: 'yoursCannotLeave',
    pieces: ['pawn'],
    about: square('d2'),
    marks: [theirs('g5', 'd2'), circle('d2')],
  };

  test('the arrows for what the opponent wins stand next to the reply, and nowhere else', () => {
    const checked = ready().play(move('f3e5'));
    const answer = follows(checked, 'd8g5 b1c3 g5d2 c1d2', 'material', true);
    const steps = watch(checked.answer({ ...answer, lost: pinned }));
    expect(steps.slice(0, 3).map(({ marks }) => marks)).toEqual([
      [theirs('d8', 'g5')],
      [theirs('g5', 'd2'), circle('d2')],
      [theirs('g5', 'd2')],
    ]);
    expect(steps[1]!.why).toEqual({ reason: pinned });
    // The solution is about something else.
    expect(steps.at(-1)!.reveal().marks).toEqual([arrow('d2', 'd4')]);
    const atOnce = watch(ready({ ...knightHangs, lost: pinned }).play(move('d2d4')));
    expect(atOnce.map(({ why }) => why)).toEqual(Array(2).fill({ reason: pinned, inGame: true }));
    expect(atOnce.map(({ marks }) => marks)).toEqual([[arrow('d2', 'd4')], []]);
  });

  test('whoever solves it at once reads what the blunder has lost in the game', () => {
    const [solution, end] = watch(ready({ ...knightHangs, lost }).play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: lost, inGame: true });
    expect(solution!.pause, 'there is time to read it').toBe('reading');
    expect(end!.why, 'it stays there').toEqual({ reason: lost, inGame: true });
    // What they have missed is about the solution, so it comes first.
    const both = watch(ready({ ...knightHangs, lost, missed }).play(move('d2d4')));
    expect(both[0]!.why).toEqual({ reason: missed });
  });

  test('whoever takes back at once reads that it was in the game where they did not', () => {
    const notTakenBack: Missed = {
      kind: 'takingBack',
      says: 'notTakenBack',
      pieces: [],
      marks: [circle('e5')],
    };
    const blunder = { ...knightHangs, missed: notTakenBack };
    for (const step of watch(ready(blunder).play(move('d2d4')))) {
      expect(step.why).toEqual({ reason: notTakenBack, inGame: true });
    }
    // Whoever makes the blunder again has just not done so here either.
    const revealed = rest(ready(blunder).play(move('f3g5'))).reveal();
    expect(revealed.why).toEqual({ reason: notTakenBack });
  });

  test('if the game has stopped there and knows why, nobody has to ask', () => {
    expect(ready({ ...knightHangs, lost }).question).toBeUndefined();
    expect(ready({ ...knightHangs, missed }).question).toBeUndefined();
  });

  test('otherwise the engine looks for it as long as the player thinks', () => {
    const begun = ready();
    expect(begun.question!.move.lastMove).toEqual(move('f3g5'));
    const { line, cost } = knightHangs;
    const told = begun.answer({ line, cost, isSure: true, lost, missed });
    expect(shown(told), 'the board does not tell what the blunder was').toEqual(shown(begun));
    expect(told.line.rest).toEqual([]);
    expect(told.question).toBeUndefined();
    expect(watch(told.play(move('d2d4')))[0]!.why).toEqual({ reason: missed });
    expect(watch(told.play(move('f3g5')))[1]!.why).toEqual({ reason: lost });
  });

  test('whoever solves it before that waits for a moment, but not for longer', () => {
    const found = ready().play(move('d2d4'));
    expect(found.awaitsReason).toBe(true);
    expect(found.pause).toBe('deciding');
    const { line, cost } = knightHangs;
    const told = found.answer({ line, cost, isSure: true, missed });
    expect(told.awaitsReason).toBe(false);
    expect(told.proceed().why).toEqual({ reason: missed });
    expect(found.proceed().why).toEqual({ reason: 'unsure' });
    const late = found.proceed().answer({ line, cost, isSure: true, missed });
    expect(late.why, 'by then nobody wants to read it any more').toEqual({ reason: 'unsure' });
  });

  test('if nothing is certain, the app says so at the solution', () => {
    const atOnce = watch(ready().answer(undefined).play(move('d2d4')));
    expect(atOnce.map(({ why }) => why)).toEqual([{ reason: 'unsure' }, { reason: 'unsure' }]);

    const again = ready().play(move('f3g5')).answer(undefined);
    for (const step of [again, ...watch(again)]) expect(step.why).toBeUndefined();
    const solution = rest(again).reveal();
    for (const step of [solution, ...watch(solution)]) {
      expect(step.why).toEqual({ reason: 'unsure' });
    }
  });

  test('for a new wrong move, only the reason of that one counts', () => {
    const revealed = rest(failed(missed)).reveal();
    expect(revealed.why).toEqual({ reason: missed });
    expect(rest(failed()).reveal().why).toEqual({ reason: 'unsure' });
  });

  test('that the opponent gives mate, the app says as well', () => {
    const mated = blunderIn(
      'f2f3 e7e5 g2g4',
      { cp: 20, moves: 'd2d4 e5d4' },
      { mate: 1, moves: 'd8h4' },
    );
    const says = (steps: Attempt[]) => steps.map(({ why }) => why);
    const atOnce = watch(ready(mated).answer(undefined).play(move('d2d4')));
    const inGame = { reason: 'opponentMates', inGame: true };
    expect(says(atOnce)).toEqual([inGame, inGame]);
    // Whoever has seen it on the board knows what it is about.
    const again = watch(ready(mated).answer(undefined).play(move('g2g4')));
    expect(again[1]!.why).toEqual({ reason: 'opponentMates' });
    const solution = again.at(-1)!.reveal();
    expect(solution.why).toEqual({ reason: 'opponentMates' });
    expect(solution.proceed().why, 'the better move does not lead to it').toBeUndefined();
  });

  test('a reason that only a newer version knows is not certain here', () => {
    const newer = { ...missed, says: 'fromTheFuture' } as unknown as Missed;
    const begun = ready({ ...knightHangs, missed: newer });
    expect(begun.question, 'the game has one, so nobody looks for another').toBeUndefined();
    const [solution] = watch(begun.play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: 'unsure' });
    expect(solution!.marks).toEqual([arrow('d2', 'd4')]);
  });

  test('marks that only a newer version can draw are left out, and the others stay', () => {
    const glow = { kind: 'glow', square: square('d8') } as unknown as Mark;
    const newer = { ...missed, marks: [glow, ...missed.marks] };
    const [solution] = watch(ready({ ...knightHangs, missed: newer }).play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: missed });
    expect(solution!.marks).toEqual([arrow('d2', 'd4'), circle('e5')]);

    const loses = { ...pinned, marks: [glow, ...pinned.marks!] };
    const [, reply] = watch(ready({ ...knightHangs, lost: loses }).play(move('f3g5')));
    expect(reply!.why).toEqual({ reason: pinned });
  });

  test('a missed mate says in how many moves it was', () => {
    const mate: Missed = { kind: 'mate', says: 'mateIn', pieces: [], moves: 3, marks: [] };
    const [solution] = watch(ready({ ...knightHangs, missed: mate }).play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: mate });
  });

  // Somebody may have changed a file with progress by hand, or it was damaged on its way.
  /** Whoever wants to make a text out of it fails. */
  const noText = { toString: 1, valueOf: 1 };

  test.each<[string, object]>([
    ['it is of no kind at all', { kind: noText }],
    ['what it says is no text', { says: noText }],
    ['its pieces are missing', { pieces: undefined }],
    ['its pieces are no list', { pieces: 'pawn' }],
    ['one of its pieces does not exist', { pieces: ['pawn', 'dragon', 'bishop'] }],
    ['its pieces have the name of something else', { pieces: ['constructor', 'theme', 'theme'] }],
    ['it has no pieces', { pieces: [] }],
    ['it does not say how long the mate takes', { kind: 'mate', says: 'mateIn', pieces: [] }],
  ])('a damaged reason is not certain either: %s', (_, damage) => {
    const damaged = {
      missed: { ...missed, ...damage } as Missed,
      lost: { ...lost, ...damage } as Lost,
    };
    const begun = ready({ ...knightHangs, ...damaged });
    expect(begun.question).toBeUndefined();
    const [solution] = watch(begun.play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: 'unsure' });
    expect(solution!.marks).toEqual([arrow('d2', 'd4')]);
  });

  test('one that lacks a single piece is none either, and the other one counts', () => {
    const fewer = { ...missed, pieces: missed.pieces.slice(0, 2) };
    const [solution] = watch(ready({ ...knightHangs, lost, missed: fewer }).play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: lost, inGame: true });
  });

  test.each<[string, unknown, Mark[]]>([
    ['there are none', undefined, []],
    ['they are no list', null, []],
    ['one of them is nothing', [null, ...missed.marks], missed.marks],
    ['one of them is of no kind at all', [{ kind: noText }, ...missed.marks], missed.marks],
  ])('damaged marks are left out, and the reason stays: %s', (_, damage, marks) => {
    const damaged = JSON.parse(JSON.stringify({ ...missed, marks: damage })) as Missed;
    const [solution] = watch(ready({ ...knightHangs, missed: damaged }).play(move('d2d4')));
    expect(solution!.why).toEqual({ reason: { ...missed, marks } });
    expect(solution!.marks).toEqual([arrow('d2', 'd4'), ...marks]);
  });
});

test('whoever solves it at once can have a look at the blunder, and it stays solved', () => {
  const solved = ready().play(move('d2d4'));
  const choices = { ownMove: true, hint: false, solution: false };
  for (const attempt of [solved, rest(solved)]) {
    expect(attempt.choices).toEqual(choices);
    expect(attempt.hint()).toBe(attempt);
    expect(attempt.reveal(), 'it comes by itself').toBe(attempt);

    const blunder = attempt.replay();
    expect(shown(blunder)).toEqual({ board: knightOut, marks: [wrong('g5')] });
    expect(blunder.status).toBe('blunder');
    const steps = watch(blunder);
    expect(board(steps[1]!)).toBe('r1b1kbnr/pppp1ppp/2n5/4p1q1/4P3/8/PPPP1PPP/RNBQKB1R');
    expect(steps[1]!.cost).toBe('material');
    expect(steps[1]!.status).toBe('blunder');
    // Then it goes on with the solution.
    expect(steps.slice(-2).map(shown)).toEqual([
      { board: toMove, marks: [arrow('d2', 'd4')] },
      { board: best, marks: [] },
    ]);
    for (const step of [blunder, ...steps]) expect(step.solved).toBe(true);
  }
});

test('whoever has asked for help sees the blunder as well, until they make another one', () => {
  const hinted = ready().play(move('f3e5')).answer(undefined).hint();
  expect(hinted.replay().status).toBe('blunder');
  expect(board(hinted.replay())).toBe(knightOut);
  const again = rest(failed()).replay();
  expect(board(again)).toBe(pawnTaken);
  expect(again.status).toBe('failed');
});

describe('a move that ends the game in a draw has no reply, but the app says what it costs', () => {
  /** White could give mate at once. If the queen goes to g6, Black cannot move any more. */
  const couldGiveMate = (moves: string, after?: WrittenFinding) =>
    blunderIn(moves, { mate: 1, moves: 'g1g7' }, after, '8/7k/5K2/8/8/8/8/6Q1 b - - 0 1');

  function endsInDraw(again: Attempt) {
    expect(shown(again)).toEqual({ board: '7k/8/5KQ1/8/8/8/8/8', marks: [wrong('g6')] });
    expect(again.solved).toBe(false);
    expect(again.cost).toBe('draw');
    expect(again.pause, 'there is something to read').toBe('reading');
    const next = again.proceed();
    expect(next.canMove, 'nothing follows it').toBe(true);
    expect(next.cost).toBeUndefined();
  }

  test('if it is the blunder once more', () => {
    endsInDraw(ready(couldGiveMate('h7h8 g1g6')).play(move('g1g6')));
  });

  test('if it is another one', () => {
    const blunder = couldGiveMate('h7h8 g1a1', { cp: 0, moves: 'h8g8' });
    const checked = ready(blunder).play(move('g1g6'));
    endsInDraw(checked.answer({ line: checked.question!.move, cost: 'draw', isGood: false }));
  });
});

describe('if the engine does not work', () => {
  const stuck = () => ready().play(move('f3e5')).answer(undefined);

  test('the move is taken back, and it does not count', () => {
    const back = stuck();
    expect(shown(back)).toEqual({ board: toMove, marks: [] });
    expect(back.line.rest).toEqual([]);
    expect(back.status).toBe('noEngine');
    expect(back.solved).toBeUndefined();
    expect(back.wrongMove).toBeUndefined();
    expect(back.canMove).toBe(true);
  });

  test('the player can try again', () => {
    const again = stuck().play(move('f3e5'));
    expect(again.status).toBe('checking');
    expect(again.question!.move.lastMove).toEqual(move('f3e5'));
  });

  test('nobody has to check the best move, and it counts as solved', () => {
    const found = stuck().play(move('d2d4'));
    expect(found.solved).toBe(true);
    expect(found.status).toBe('solved');
    expect(found.choices!.solution, 'nobody can take that back').toBe(false);
    expect(found.reveal()).toBe(found);
  });

  test('or ask for help, and then it does not count as solved', () => {
    const back = stuck();
    expect(back.choices).toEqual({ ownMove: false, hint: true, solution: true });
    const hinted = back.hint();
    expect(hinted.marks).toEqual([circle('d2')]);
    expect(hinted.solved).toBe(false);
    expect(hinted.status).toBe('findBetter');
    expect(hinted.play(move('d2d4')).solved).toBe(false);
    const revealed = back.reveal();
    expect(revealed.solved).toBe(false);
    expect(rest(revealed).status).toBe('solution');
    expect(board(rest(revealed))).toBe(best);
  });
});

test('whatever the player does while a move is checked, the board comes back to it', () => {
  const checked = ready().play(move('f1b5'));
  const { question } = checked;
  const answer = { line: question!.move, isGood: true };
  for (const looking of [checked.stop(), checked.browse(checked.line.first())]) {
    expect(looking.question).toBe(question);
    const found = looking.answer(answer);
    expect(board(found)).toBe(bishopOut);
    expect(board(rest(found)), 'and the solution comes by itself').toBe(best);
  }
});
