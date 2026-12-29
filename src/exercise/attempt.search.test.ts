import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { aftermath } from '../why/aftermath';
import allCases from '../why/cases.json';
import { gameUpTo, readFinding, solutionOf, type Case } from '../why/cases.test-support';
import type { Lost } from '../why/lost';
import { Attempt } from './attempt';
import {
  arrow,
  board,
  circle,
  follows,
  fork,
  forked,
  hangs,
  losesKnight,
  move,
  rest,
  right,
  shown,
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

test('after the reply to a wrong move the board goes back, and the player searches on', () => {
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

const says = (attempt: Attempt) => {
  const { reason } = attempt.why ?? {};
  return typeof reason === 'string' ? reason : reason?.says;
};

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
  expect(other.question!.move.lastMove).toEqual(move('f4d3'));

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

test('the attempt says where the player stands', () => {
  const statuses = (attempts: Attempt[]) => attempts.map(({ status }) => status);
  const start = Attempt.at(fork, undefined, 'search');
  const failed = start.proceed().play(move('f4h5'));
  const certain = follows(failed, 'g3g4', 'worse', true);
  expect(statuses([start, start.proceed()])).toEqual(['find', 'find']);
  expect(statuses([failed, ...watch(failed.answer(certain))])).toEqual([
    ...['failed', 'failed', 'failed'],
    'findBetter',
  ]);
  const searching = rest(failed.answer(certain));
  expect(searching.browse(searching.line.first()).status).toBe('findBetter');

  const found = searching.play(move('f4e2'));
  const last = found.proceed().play(move('e2g3'));
  expect(statuses([found, found.proceed(), last])).toEqual(['found', 'find', 'found']);
  expect(statuses([failed.reveal(), last.reveal()])).toEqual(['comes', 'solution']);

  const solved = start.proceed().play(move('f4e2'));
  expect(solved.status, 'nothing was wrong before').toBe('find');
  expect(solved.proceed().play(move('e2g3')).status).toBe('solved');

  const inTheTest = Attempt.at(fork).proceed().play(move('f4h5'));
  const answered = inTheTest.answer(follows(inTheTest, 'g3g4', 'worse', true));
  expect(statuses(watch(answered).slice(0, 4))).toEqual([
    ...['failed', 'failed', 'failed'],
    'solution',
  ]);
});

test('that the opponent gives mate stands next to the reply, not next to the better move', () => {
  const failed = ready(fork).play(move('f4h5'));
  const steps = watch(failed.answer(follows(failed, 'g3g4 b5c4', 'mate', false)));
  expect(steps.map(says)).toEqual([undefined, 'opponentMates', 'opponentMates', undefined]);
  expect(steps.map(({ pause }) => pause)).toEqual(['reply', 'reading', 'reply', 'player']);

  const found = steps.at(-1)!.play(move('f4e2'));
  expect(found.why, 'it would sound as if this one led to the mate').toBeUndefined();
  expect(found.pause).toBe('opponent');
  expect(says(steps.at(-1)!.reveal())).toBe('opponentMates');

  // In the test, it comes with the solution.
  const inTheTest = Attempt.at(fork).proceed().play(move('f4h5'));
  const [, replied] = watch(inTheTest.answer(follows(inTheTest, 'g3g4', 'mate', false)));
  expect(replied!.cost).toBe('mate');
  expect(replied!.why).toBeUndefined();
});

describe('what the wrong move loses', () => {
  const failed = ready(fork).play(move('f4h5'));
  const certain = { ...follows(failed, 'g3h4 b5c4', 'material', false), lost: losesKnight };
  const open = { ...certain, lost: 'open' as const };
  const replied = (answer = open) => failed.answer(answer).proceed().proceed();

  test('stands next to the reply, as long as that is there', () => {
    const steps = watch(failed.answer(certain));
    expect(steps.map(says)).toEqual([undefined, 'newSquare', 'newSquare', undefined]);
    expect(steps.map(({ marks }) => marks)).toEqual([
      ...[[theirs('g3', 'h4')], [arrow('b5', 'c4')]],
      ...[[], []],
    ]);
    expect(steps.map(({ pause }) => pause)).toEqual(['reply', 'reading', 'reply', 'player']);
  });

  test('does not come up again next to the better move, as if that one were to blame', () => {
    const start = rest(failed.answer(certain));
    const found = start.play(move('f4e2'));
    expect(found.why).toBeUndefined();
    expect(found.pause).toBe('opponent');

    // The solution explains itself, as if there had been no wrong move.
    const solution = start.reveal();
    expect(solution.why).toEqual({ gain: 'material' });
    expect(solution.marks, 'only the better move').toEqual([arrow('f4', 'e2')]);
    expect(solution.pause).toBe('solution');
    const steps = watch(solution);
    expect(steps.map(says)).toEqual([undefined, undefined, undefined]);
    expect(steps.map(({ why }) => why!.motif?.says)).toEqual(Array(3).fill('attacksBoth'));

    // Without a motif it names the theme.
    const theme = ready({ ...fork, moves: fork.moves.slice(0, 2) }).play(move('f4h5'));
    const named = { ...follows(theme, 'g3h4 b5c4', 'material', false), lost: losesKnight };
    expect(rest(theme.answer(named)).reveal().why).toMatchObject({ theme: 'fork' });
  });

  test('gives way to what the player has missed, once the better move is there', () => {
    const steps = watch(failed.answer({ ...certain, isSure: true }));
    expect(steps.map(says)).toEqual([undefined, 'newSquare', 'newSquare', undefined]);
    expect(says(steps.at(-1)!.play(move('f4e2')))).toBe('wouldAttackBoth');
    expect(says(steps.at(-1)!.reveal())).toBe('wouldAttackBoth');
  });

  test('takes the place of saying that the opponent gives mate', () => {
    const threat: Lost = { kind: 'mateThreatened', says: 'mateThreatened', pieces: [] };
    const steps = watch(failed.answer({ ...certain, cost: 'mate', lost: threat }));
    expect(steps.map(says)).toEqual([
      ...[undefined, 'mateThreatened'],
      ...['mateThreatened', undefined],
    ]);
    expect(says(steps.at(-1)!.reveal()), 'the reply has said enough').toBeUndefined();
  });

  test('keeps the board at the reply until the engine has looked twice', () => {
    const waiting = replied();
    expect(waiting.pause).toBe('deciding');
    expect(waiting.awaitsReason).toBe(true);
    expect(waiting.why).toBeUndefined();

    const sure = waiting.answer(certain);
    expect(shown(sure)).toEqual(shown(waiting));
    expect(says(sure)).toBe('newSquare');
    const unsure = waiting.answer({ ...certain, lost: undefined });
    expect(unsure.why, 'whether anything else is certain, the solution will tell').toBeUndefined();
    const broken = waiting.answer();
    expect(broken.why).toBeUndefined();
    for (const decided of [sure, unsure, broken]) {
      expect(decided.pause).toBe('reading');
      expect(decided.awaitsReason).toBe(false);
    }
  });

  test('does not come up in the middle if that took too long, but the next time', () => {
    const late = replied().proceed();
    expect(late.awaitsReason).toBe(false);
    expect(late.pause).toBe('reply');
    expect(late.browse(late.line.back()).awaitsReason, 'nobody waits twice').toBe(false);
    const known = late.answer(certain);
    expect(known.why).toBeUndefined();
    expect(rest(known).why).toBeUndefined();
    expect(watch(rest(known).replay()).map(says)).toEqual([
      ...[undefined, 'newSquare'],
      ...['newSquare', undefined],
    ]);
    expect(says(rest(known).reveal())).toBeUndefined();
  });

  test('follows later if the player goes on by hand meanwhile', () => {
    const waiting = replied();
    const next = waiting.browse(waiting.line.forward());
    expect(next.why).toBeUndefined();
    expect(says(next.answer(certain))).toBe('newSquare');
    expect(waiting.stop().proceed(), 'nobody is in a hurry').toEqual(waiting.stop());
  });

  test('holds up the solution and the next move as well, because it decides what stands there', () => {
    const start = rest(failed.answer(open));
    const [asked, found] = [start.reveal(), start.play(move('f4e2'))];
    for (const attempt of [asked, found]) expect(attempt.pause).toBe('deciding');
    expect(says(asked.answer(certain))).toBeUndefined();
    expect(found.answer(certain).why).toBeUndefined();
    const unsure = { ...certain, lost: undefined };
    for (const attempt of [asked, found]) expect(says(attempt.answer(unsure))).toBe('unsure');

    // What the player has missed can be certain before that. Then nothing has to wait.
    const mate = ready(twoMates).play(move('b1b7'));
    const answer = { ...follows(mate, 'c5b7', 'material', true), lost: 'open' as const };
    const missed = rest(mate.answer(answer)).play(move('a1a8'));
    expect(says(missed)).toBe('mateAtOnce');
    expect(missed.question, 'the reply will still need it').toBe(mate.question);
  });
});

test('on strategy there is no reply, so the board goes back at once', () => {
  // Whether a quiet move loses anything, nobody can say. Everything else is as with other puzzles.
  const failed = Attempt.at(
    {
      fen: '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1 b - - 1 31',
      moves: ['f4e2'],
      area: 'strategy',
      themes: ['kingSafety'],
    },
    undefined,
    'search',
  ).play(move('f4h5'));
  expect(failed.question).toBeUndefined();
  const start = failed.proceed();
  expect(shown(start)).toEqual({ board: beforeFork, marks: [] });
  expect(start.canMove).toBe(true);
  expect(start.hint().marks).toEqual([circle('f4')]);
  expect(watch(start.replay()).map(shown)).toEqual([shown(start)]);
  const own = start.browse(start.line.forward());
  expect(shown(own)).toEqual(shown(failed));

  expect(start.reveal().why).toEqual({ theme: 'kingSafety' });
  const found = start.play(move('f4e2'));
  expect(found.marks).toEqual([right('e2')]);
  expect(found.why, 'the theme comes with the solution').toBeUndefined();
  expect(found.proceed().why).toEqual({ theme: 'kingSafety' });
});

/** Everything a player can do at the fork, apart from finding a move of the solution. */
const ways: Record<string, (attempt: Attempt) => Attempt> = {
  'goes on by itself': (attempt) => attempt.proceed(),
  draws: (attempt) => attempt.stop(),
  hint: (attempt) => attempt.hint(),
  'own move': (attempt) => attempt.replay(),
  first: (attempt) => attempt.browse(attempt.line.first()),
  back: (attempt) => attempt.browse(attempt.line.back()),
  forward: (attempt) => attempt.browse(attempt.onward ?? attempt.line.forward()),
  last: (attempt) => attempt.browse(attempt.onward ?? attempt.line.last()),
  'same move': (attempt) => attempt.play(move('f4h5')),
  'another move': (attempt) => attempt.play(move('f4d3')),
};

/** Goes everywhere that these ways lead to, and tells how it got there. */
function explore(
  start: Attempt,
  ways: Record<string, (attempt: Attempt) => Attempt>,
  visit: (attempt: Attempt, way: string) => void,
): void {
  /** Everything one can tell two attempts apart by. */
  const looks = (attempt: Attempt) => {
    const { phase, pause, line, marks, why, cost, choices, question, onward } = attempt;
    const waits = attempt.proceed() === attempt;
    return [
      ...[phase, pause, line.ply, line.first().rest, marks, why, cost, choices, waits],
      ...[question?.move.lastMove, onward?.ply],
    ];
  };
  const seen = new Set<string>();
  let latest = [{ attempt: start, way: 'start' }];
  while (latest.length) {
    const next: typeof latest = [];
    for (const { attempt, way } of latest) {
      // What the app has made up its mind about may only show in the solution.
      const look = JSON.stringify([attempt, attempt.reveal().proceed()].map(looks));
      if (seen.has(look)) continue;
      seen.add(look);
      visit(attempt, way);
      for (const [name, go] of Object.entries(ways)) {
        next.push({ attempt: go(attempt), way: `${way}, ${name}` });
      }
    }
    latest = next;
  }
  expect(seen.size, 'it has been everywhere').toBeGreaterThan(100);
}

test('nothing the player can do gives the solution away, except for asking or finding it', () => {
  const failed = ready(fork).play(move('f4h5'));
  const answers = [
    follows(failed, 'g3g4', undefined),
    follows(failed, 'g3g4 b5c4', 'worse'),
    follows(failed, 'g3g4 b5c4', 'worse', true),
    follows(failed, 'g3g4', 'mate', false),
    { ...follows(failed, 'g3h4 b5c4', 'material', false), lost: 'open' as const },
    { ...follows(failed, 'g3h4 b5c4', 'material', true), lost: losesKnight },
    // The knight comes back, and then it could fork after all.
    follows(failed, 'g3g4 h5f4 g4g3 f4e2 g1h2', 'missed', true),
    undefined,
  ];
  const told = answers.map((answer, i) => [
    `answer ${i}`,
    (attempt: Attempt) => attempt.answer(answer),
  ]);
  explore(failed, { ...ways, ...Object.fromEntries(told) }, (attempt, way) => {
    expect(['player', 'wrong', 'waiting', 'reply'], way).toContain(attempt.phase);
    expect(['opponentMates', 'newSquare', undefined], way).toContain(says(attempt));
    expect(attempt.motif ?? attempt.why?.gain ?? attempt.why?.theme, way).toBeUndefined();
    expect(attempt.marks, way).not.toContainEqual(arrow('f4', 'e2'));
    if (!way.includes('hint')) expect(attempt.marks, way).not.toContainEqual(circle('f4'));
    for (const line of [attempt.line, attempt.onward ?? attempt.line]) {
      expect(line.first().rest, way).not.toContainEqual(move('f4e2'));
    }
    expect(attempt.solved, way).toBe(false);
  });
});

test('nothing the player can do leaves the reason open, as long as the engine is in time', () => {
  const failed = ready(fork).play(move('f4h5'));
  const answer = follows(failed, 'g3g4', 'worse');
  // The engine only ever speaks about the latest question.
  const tell = (news: typeof answer) => (attempt: Attempt) => {
    const { lastMove } = attempt.question?.move ?? {};
    return lastMove && makeUci(lastMove) === 'f4h5' ? attempt.answer(news) : attempt;
  };
  const more: typeof ways = {
    ...ways,
    'goes on by itself': (attempt) => (attempt.pause === 'deciding' ? attempt : attempt.proceed()),
    'asks for the solution': (attempt) => attempt.reveal(),
    'finds the move': (attempt) => attempt.play(move('f4e2')),
    'finds the last move': (attempt) => attempt.play(move('e2g3')),
    'another one there': (attempt) => attempt.play(move('e2d4')),
    'first answer': tell(answer),
    'last answer': tell({ ...answer, isSure: true }),
  };
  explore(failed, more, (attempt, way) => {
    expect(says(attempt), way).not.toBe('unsure');
  });
});

describe('how it goes on after the reply', () => {
  /** The moves that the board shows after the wrong one. */
  const shownAfter = (failed: Attempt) => {
    const { line } = watch(failed).find(({ phase }) => phase === 'reply')!;
    return line.at(failed.line.ply).rest.map(makeUci).join(' ');
  };

  test('ends before a move of the player that the solution holds as well', () => {
    const shorter: Record<string, string> = {};
    for (const example of allCases as Case[]) {
      const { puzzle, ply, wrong, after, start } = example;
      const moves = puzzle.moves.split(' ');
      const failed = [...moves.slice(0, ply), wrong].reduce(
        (attempt, uci, i) => (i % 2 ? attempt.play(move(uci)) : attempt.proceed()),
        Attempt.at({ ...fork, fen: puzzle.fen, moves }, undefined, 'search'),
      );
      const found = aftermath(gameUpTo(example), readFinding(after), readFinding(start));
      const shown = shownAfter(failed.answer({ ...found, isSure: false }));
      const all = found.line.rest.map(makeUci).join(' ');
      expect(all.startsWith(shown), puzzle.id).toBe(true);
      if (shown !== all) shorter[puzzle.id] = shown;

      const own = shown.split(' ').filter((_, i) => i % 2 === 1);
      const toFind = solutionOf(example).rest.filter((_, i) => i % 2 === 0);
      for (const uci of toFind.map(makeUci)) expect(own, puzzle.id).not.toContain(uci);
    }
    expect(shorter).toEqual({
      '0cEqf': 'c4b3',
      '2Judk': 'f3b3',
      '62AXb': 'f4g5',
      '7xH4y': 'c4d3',
      DO9zY: 'b8b1',
      // The king goes back and forth. Then it is as before the wrong move.
      FuoxS: 'f3e2 f6b2 e2f3',
      KJT33: 'g4f5',
      Ps9GL: 'b1c2',
      fVvyO: 'c6c7',
    });
  });

  test('ends before any mate that was already there', () => {
    const failed = ready(twoMates).play(move('h2h3'));
    expect(shownAfter(failed.answer(follows(failed, 'c5e4 b1b8', 'missed')))).toBe('c5e4');
    expect(shownAfter(failed.answer(follows(failed, 'c5e4 b1b7 h7h6 b7b8', 'missed')))).toBe(
      'c5e4 b1b7 h7h6 b7b8',
    );
  });

  test('never ends before the reply, even if a move of the solution leads over the same squares', () => {
    // White takes the rook on f7, and from there gives mate on f8.
    const takesFirst = {
      ...fork,
      fen: '7k/pp3rpp/8/8/8/8/6PP/5RK1 b - - 0 1',
      moves: ['b7b6', 'f1f7', 'a7a6', 'f7f8'],
    };
    const failed = ready(takesFirst).play(move('f1a1'));
    expect(shownAfter(failed.answer(follows(failed, 'f7f8 a1a7', 'missed')))).toBe('f7f8 a1a7');
  });

  test('shows all of it in the test, where the solution comes next anyway', () => {
    const failed = Attempt.at(fork).proceed().play(move('f4h5'));
    const moves = 'g3g4 h5f4 g4g3 f4e2 g1h2';
    expect(shownAfter(failed.answer(follows(failed, moves, 'missed', true)))).toBe(moves);
  });
});

describe('a hint', () => {
  test('marks the piece that has to move, until it has', () => {
    const hinted = searching().hint();
    expect(shown(hinted)).toEqual({ board: beforeFork, marks: [circle('f4')] });
    expect(hinted.canMove).toBe(true);
    expect(hinted.choices!.hint, 'it is there already').toBe(false);

    const back = hinted.browse(hinted.line.back());
    expect(back.marks).toEqual([]);
    expect(back.choices!.hint, 'it leads back').toBe(true);
    expect(shown(back.hint())).toEqual(shown(hinted));

    const again = rest(hinted.play(move('f4d3')).answer());
    expect(shown(again)).toEqual(shown(hinted));

    const next = hinted.play(move('f4e2')).proceed();
    expect(next.marks, 'the next move has none yet').toEqual([]);
    expect(next.hint().marks).toEqual([circle('e2')]);
  });

  test('takes the board back to where the player searches', () => {
    const failed = ready(fork).play(move('f4h5'));
    const answered = failed.answer(follows(failed, 'g3g4', 'worse', true));
    for (const attempt of [failed, failed.proceed(), answered.proceed(), answered.stop()]) {
      expect(attempt.choices!.hint).toBe(true);
      const hinted = attempt.hint();
      expect(shown(hinted)).toEqual({ board: beforeFork, marks: [circle('f4')] });
      expect(hinted.canMove).toBe(true);
      expect(hinted.play(move('f4e2')).proceed().canMove, 'it goes on by itself').toBe(true);
    }
  });

  test('comes only after the first wrong move, never in the test, and not for the opponent', () => {
    const start = ready(fork);
    const right = start.play(move('f4e2'));
    const found = searching().play(move('f4e2'));
    const inTheTest = Attempt.at(fork).proceed().play(move('f4h5'));
    for (const attempt of [Attempt.at(fork, undefined, 'search'), start, right, inTheTest]) {
      expect(attempt.choices).toBeUndefined();
      expect(attempt.hint()).toBe(attempt);
    }
    expect(found.choices!.hint).toBe(false);
    expect(found.hint()).toBe(found);
  });
});

describe('the solution', () => {
  const failed = ready(fork).play(move('f4h5'));
  const certain = follows(failed, 'g3g4', 'worse', true);
  const start = { board: beforeFork, marks: [arrow('f4', 'e2'), ...forked] };

  test('plays once the player asks for it, with the reason and the motif', () => {
    const answered = failed.answer(certain);
    for (const attempt of [answered, answered.proceed(), answered.stop(), rest(answered)]) {
      expect(attempt.choices!.solution).toBe(true);
      const solution = attempt.reveal();
      expect(shown(solution)).toEqual(start);
      expect(says(solution)).toBe('wouldAttackBoth');
      expect(solution.pause).toBe('reading');
      expect(solution.canMove).toBe(false);
      expect(solution.choices).toMatchObject({ hint: false, solution: false });
      expect(watch(solution).map(shown)).toEqual([
        { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1', marks: forked },
        {
          board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
          marks: [arrow('e2', 'g3')],
        },
        { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2', marks: [] },
      ]);
    }
  });

  test('waits until the engine has made up its mind about the reason', () => {
    const open = failed.answer({ ...certain, isSure: undefined });
    for (const attempt of [failed, failed.proceed(), open, open.proceed(), rest(open)]) {
      const asked = attempt.reveal();
      expect(asked.phase).toBe('deciding');
      expect(shown(asked)).toEqual({ board: beforeFork, marks: [] });
      expect(asked.why).toBeUndefined();
      expect(asked.canMove).toBe(false);
      expect(asked.choices).toMatchObject({ hint: false, solution: false });
      expect(shown(asked.answer(certain))).toEqual(start);
      expect(says(asked.answer({ ...certain, isSure: false }))).toBe('unsure');
      expect(says(asked.answer()), 'the engine does not work').toBe('unsure');

      const late = asked.proceed();
      expect(shown(late)).toEqual({ board: beforeFork, marks: [arrow('f4', 'e2')] });
      expect(says(late), 'it takes too long').toBe('unsure');
      expect(says(late.answer(certain)), 'nobody wants to read something else').toBe('unsure');
    }
  });

  test('does not wait where there is nothing to find out', () => {
    const mate = ready(twoMates).play(move('b1b7')).reveal();
    expect(says(mate)).toBe('mateAtOnce');
    const unsure = failed.answer({ ...certain, isSure: false });
    expect(says(unsure.reveal())).toBe('unsure');
    const mated = failed.answer({ ...certain, cost: 'mate', isSure: false });
    expect(says(mated.reveal())).toBe('opponentMates');
  });

  test('also begins if the player goes on by hand, and then the reason still follows', () => {
    const asked = failed.reveal();
    const forward = asked.browse(asked.line.forward());
    const back = forward.browse(forward.line.back());
    const known: [Attempt, string][] = [
      [back.answer(certain), 'wouldAttackBoth'],
      [forward.answer(certain).browse(back.line), 'wouldAttackBoth'],
      [back.answer({ ...certain, isSure: false }), 'unsure'],
      [back.answer(), 'unsure'],
      [back.proceed(), 'unsure'],
      [forward.proceed().browse(back.line), 'unsure'],
    ];
    expect(board(forward)).toBe('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1');
    for (const attempt of [forward, back]) {
      expect(attempt.pause, 'as long as it may take').toBe('deciding');
      expect(says(attempt), 'nothing that would have to change').toBeUndefined();
      expect(attempt.why!.gain).toBe('material');
    }
    expect(forward.motif!.says, 'that is certain in any case').toBe('attacksBoth');
    expect(back.why!.theme).toBeUndefined();
    for (const [attempt, reason] of known) {
      expect(board(attempt)).toBe(beforeFork);
      expect(says(attempt)).toBe(reason);
      expect(says(attempt.answer({ ...certain, isSure: reason === 'unsure' }))).toBe(reason);
      expect(watch(attempt), 'it does not play').toEqual([]);
    }
    expect(shown(known[0]![0])).toEqual(start);
  });

  test('also begins if the player draws, but then it does not play', () => {
    const asked = failed.reveal();
    for (const solution of [asked.stop().proceed(), asked.stop().answer(certain)]) {
      expect(solution.phase).toBe('solution');
      expect(watch(solution)).toEqual([]);
    }
  });

  test('goes on from a later move, and there is nothing to wait for', () => {
    const open = rest(failed.answer({ ...certain, isSure: undefined }));
    const next = open.play(move('f4e2')).answer(certain).proceed();
    const solution = next.reveal();
    expect(shown(solution)).toEqual({
      board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
      marks: [arrow('e2', 'g3'), circle('g3')],
    });
    expect(solution.motif!.says, 'why this one works, not the one before').toBe('isWorthMore');
    expect(says(solution)).toBeUndefined();
    expect(watch(solution).map(board)).toEqual(['4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2']);
  });

  test('plays from its start once the player has found all of it, and that solves nothing', () => {
    const found = rest(failed.answer(certain)).play(move('f4e2')).proceed();
    const last = found.play(move('e2g3'));
    expect(last.phase).toBe('complete');
    expect(last.marks).toEqual([right('g3')]);
    expect(last.solved).toBe(false);
    expect(last.canMove).toBe(false);
    expect(last.pause).toBe('complete');
    const whole = watch(last);
    expect(whole.map(board)).toEqual([
      beforeFork,
      '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1',
      '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
      '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2',
    ]);
    expect(whole.every(({ solved, phase }) => solved === false && phase === 'solution')).toBe(true);
    // Whoever does not want to wait for it has it at once.
    expect(shown(last.reveal())).toEqual(shown(whole[0]!));
    expect(board(last.browse(last.line.back()))).toBe(board(whole[2]!));
  });

  test('shows why it works before the wrong move as well', () => {
    const missed = ready(fork).play(move('f4e2')).proceed().play(move('e2d4'));
    const answer = follows(missed, 'g3g4', 'worse', false);
    const whole = watch(rest(missed.answer(answer)).play(move('e2g3')));
    expect(whole.map(shown)).toEqual([
      { board: beforeFork, marks: [arrow('f4', 'e2')] },
      { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1', marks: forked },
      {
        board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
        marks: [arrow('e2', 'g3')],
      },
      { board: '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2', marks: [] },
    ]);
    expect(whole.map(({ why }) => why!.motif?.says)).toEqual([
      ...[undefined, 'attacksBoth'],
      ...[undefined, undefined],
    ]);
    expect(whole.map(says)).toEqual([undefined, undefined, 'unsure', undefined]);
  });

  test('waits after the last move as well, if it is still open why the other one was wrong', () => {
    // Only one move, and it takes the rook.
    const failed = ready({ ...hangs, moves: hangs.moves.slice(0, 2) }).play(move('a5a4'));
    const certain = follows(failed, 'c7c5', 'worse', true);
    const last = failed.proceed().proceed().play(move('a5f5'));
    expect(last.phase).toBe('complete');
    expect(last.marks).toEqual([right('f5')]);
    expect(last.pause).toBe('deciding');

    const sure = last.answer(certain);
    expect(sure.phase, 'it is there to read').toBe('complete');
    expect(sure.pause).toBe('reading');
    expect(says(sure)).toBe('wasUncovered');
    expect(sure.marks).toEqual([right('f5'), circle('f5')]);
    expect(says(last.reveal().answer(certain))).toBe('wasUncovered');
    expect(says(last.proceed())).toBe('unsure');
    // Whoever goes back before that does not miss it either.
    const back = last.browse(last.line.back());
    expect(back.phase).toBe('solution');
    expect(back.why, 'no motif either, because the reason would take its place').toEqual({
      gain: 'material',
    });
    expect(says(back.answer(certain))).toBe('wasUncovered');
    expect(says(back.proceed())).toBe('unsure');
  });

  test('only holds up the next move as long as the reason of the last wrong one is open', () => {
    const found = failed.hint().play(move('f4e2'));
    expect(found.awaitsReason).toBe(true);
    expect(found.pause).toBe('deciding');
    expect(found.answer({ ...certain, isSure: undefined }).awaitsReason).toBe(true);
    const back = found.browse(found.line.back());
    expect(back.awaitsReason, 'wherever the player is looking').toBe(true);
    for (const attempt of [
      ...[found.answer(certain), found.answer(), found.proceed()],
      rest(failed.answer(certain)).play(move('f4e2')),
      ready(fork).play(move('f4e2')),
      ...[failed, failed.hint(), failed.reveal(), failed.reveal().stop().proceed()],
    ]) {
      expect(attempt.awaitsReason).toBe(false);
    }
  });

  test('stays hidden until then', () => {
    const start = ready(fork);
    const inTheTest = Attempt.at(fork).proceed().play(move('f4h5'));
    for (const attempt of [start, start.play(move('f4e2')), inTheTest]) {
      expect(attempt.reveal()).toBe(attempt);
    }
  });
});

describe('the own move', () => {
  const failed = ready(fork).play(move('f4h5'));
  const certain = follows(failed, 'g3g4', 'worse', true);
  const start = rest(failed.answer(certain));
  const reply = [
    { board: knightAtEdge, marks: [theirs('g3', 'g4')] },
    { board: afterReply, marks: [] },
  ];

  test('comes back with its reply, as often as the player likes', () => {
    let attempt = start;
    for (let i = 0; i < 3; i++) {
      expect(attempt.choices!.ownMove).toBe(true);
      const again = attempt.replay();
      expect(shown(again)).toEqual({ board: knightAtEdge, marks: [wrong('h5')] });
      expect(again.choices!.ownMove, 'it is there already').toBe(false);
      const steps = watch(again);
      expect(steps.map(shown)).toEqual([...reply, { board: beforeFork, marks: [] }]);
      expect(steps[1]!.cost).toBe('worse');
      attempt = steps.at(-1)!;
      expect(attempt.canMove).toBe(true);
    }
    const [arrowOfReply] = watch(start.replay());
    expect(shown(arrowOfReply!.replay()), 'from its start').toEqual(shown(start.replay()));
    expect(rest(start.hint().replay()).marks, 'the hint stays').toEqual([circle('f4')]);
  });

  test('can be seen again while the solution is on the board, which follows it', () => {
    const solution = start.reveal();
    for (const attempt of [solution, solution.stop(), rest(solution)]) {
      expect(attempt.choices!.ownMove).toBe(true);
      const steps = watch(attempt.replay());
      expect(steps.slice(0, 2).map(shown)).toEqual(reply);
      expect(shown(steps[2]!), 'what it costs stays for a moment').toEqual({
        board: beforeFork,
        marks: [],
      });
      expect(steps[2]!.cost).toBe('worse');
      expect(steps.slice(3).map(shown)).toEqual([solution, ...watch(solution)].map(shown));
      expect(says(steps[3]!)).toBe('wouldAttackBoth');
    }
    const end = solution.replay().browse(solution.replay().line.last());
    expect(shown(end.browse(end.onward!))).toEqual(shown(solution));
  });

  test('leads back to the game once the player has found the better move', () => {
    const found = start.play(move('f4e2'));
    const steps = watch(found.replay());
    expect(steps.slice(0, 2).map(shown)).toEqual(reply);
    for (const step of steps.slice(0, 2)) expect(says(step), 'not at the reply').toBeUndefined();
    expect(shown(steps[2]!)).toEqual(shown(found));
    expect(says(steps[2]!)).toBe('wouldAttackBoth');

    const next = found.proceed();
    expect(shown(rest(next.replay()))).toEqual(shown(next));
    expect(rest(next.replay()).canMove).toBe(true);

    // By hand as well, forward and back
    const own = next.replay();
    const end = own.browse(own.line.last());
    expect(board(end)).toBe(afterReply);
    expect(shown(end.browse(end.onward!))).toEqual(shown(next));
    const before = own.browse(own.line.back());
    expect(shown(before)).toEqual({ board: beforeFork, marks: [] });
    expect(before.canMove, 'this one is found').toBe(false);
    expect(board(before.browse(before.line.forward()))).toBe(board(found));
    expect(shown(before.browse(before.line.last()))).toEqual(shown(next));
  });

  test('leads into the whole solution once everything is found', () => {
    const last = start.play(move('f4e2')).proceed().play(move('e2g3'));
    const steps = watch(last.replay());
    expect(steps.slice(0, 2).map(shown)).toEqual(reply);
    expect(steps[2]!.phase).toBe('back');
    expect(steps.slice(3).map(board)).toEqual(watch(last).map(board));
  });

  test('waits for the reply if there is none yet', () => {
    const early = failed.proceed().proceed();
    const waiting = early.replay().proceed();
    expect(waiting.pause).toBe('waiting');
    expect(shown(waiting.answer(certain))).toEqual(reply[0]);
    expect(shown(waiting.proceed()), 'and not for ever').toEqual(shown(early));
  });

  test('says next to the better move what the engine has found out meanwhile', () => {
    const open = rest(failed.answer({ ...certain, isSure: undefined }));
    const own = open.play(move('f4e2')).replay().answer(certain);
    const back = watch(own).find(({ phase }) => phase === 'opponent')!;
    expect(says(back)).toBe('wouldAttackBoth');
    expect(back.pause).toBe('reading');
  });

  test('is not there before the first wrong move, nor in the test', () => {
    const start = ready(fork);
    const inTheTest = Attempt.at(fork).proceed().play(move('f4h5'));
    for (const attempt of [start, start.play(move('f4e2')), inTheTest]) {
      expect(attempt.replay()).toBe(attempt);
    }
  });
});
