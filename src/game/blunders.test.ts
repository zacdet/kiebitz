import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { Line } from '../board/line';
import { blundersIn, pastBlundersIn } from './blunders';
import type { Entry, Halt, RecordedEntry } from './entry';
import { evaluationOf } from './evaluation';
import { Game } from './game';
import {
  begin,
  kept,
  knightHangsTwice,
  looked,
  lookedAtKnight,
  play,
  read,
} from './game.test-support';

/** The blunders in a game, by the moves up to them. */
const found = (game: Game) =>
  blundersIn(JSON.parse(JSON.stringify(game.entries)) as Entry[]).map(({ line, ...more }) => ({
    moves: movesOf(line),
    ...more,
  }));

const movesOf = (line: Line) => line.first().rest.slice(0, line.ply).map(makeUci).join(' ');

/** White gives away a knight, and Black can take it. */
const upToTheBlunder = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6 f3g5');
const knightHangs = lookedAtKnight(upToTheBlunder);

/** The player takes that back, only to do it once more. */
const doneAgain = (game: Game) => lookedAtKnight(play(game.takeBack(), 'f3g5'));

test('the entries of a game tell which moves were blunders', () => {
  const [blunder, ...others] = found(play(knightHangs, 'd8g5 d2d4'));
  expect(others).toEqual([]);
  expect(blunder).toMatchObject({ moves: 'e2e4 e7e5 g1f3 b8c6 f3g5', cost: 'material' });
  expect(blunder!.better.rest.map(makeUci)).toEqual(['f1b5']);
});

test('a blunder stays one after the player has taken it back', () => {
  const better = play(knightHangs.takeBack(), 'f1b5 a7a6');
  expect(found(better)).toHaveLength(1);
  expect(found(doneAgain(knightHangs))).toHaveLength(2);
});

test('the strength at the beginning of the game decides', () => {
  const blundersOf = (strength: number) =>
    found(
      looked(
        play(begin('white', { strength }), 'e2e4 e7e5 a2a3'),
        { cp: 0, moves: 'g1f3 b8c6' },
        { cp: 240, moves: 'g8f6 b1c3' },
      ),
    );
  expect(blundersOf(1300)).toHaveLength(0);
  expect(blundersOf(1600)).toHaveLength(1);
});

test('a move that the engine has not looked at is no blunder, nor is one of the opponent', () => {
  expect(found(play(upToTheBlunder, 'd8g5 d2d4'))).toEqual([]);
  const theirs = looked(
    play(begin('black'), 'e2e4 e7e5 g1f3 b8c6 f3g5'),
    { cp: 30, moves: 'f1b5 a7a6' },
    { cp: 420, moves: 'd8g5 d2d4' },
  );
  expect(found(theirs)).toEqual([]);
});

test('an evaluation may come later, together with those of other moves', () => {
  const game = play(upToTheBlunder, 'd8g5 a2a3');
  const first = evaluationOf(
    game.line.at(5),
    {
      before: read({ cp: 30, moves: 'f1b5 a7a6' })!,
      after: read({ cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' }),
    },
    1_000_000,
  );
  const second = evaluationOf(
    game.line.at(7),
    {
      before: read({ cp: -400, moves: 'd2d4 g5g6' })!,
      after: read({ cp: 880, moves: 'g5g2 h1g1 g2h2 b1c3 g8f6 d2d3 f8c5' }),
    },
    1_000_000,
  );
  const both = game.note({ ...first, found: [...first.found, ...second.found] });
  expect(found(both).map(({ moves }) => moves)).toEqual([
    'e2e4 e7e5 g1f3 b8c6 f3g5',
    'e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 a2a3',
  ]);
});

describe('in a game that is kept', () => {
  const BEGAN = Date.UTC(2026, 11, 1, 20);

  test('a blunder tells in which game it was, when, and against whom', () => {
    const game = play(knightHangs, 'd8g5 d2d4');
    // Before it come the beginning and four moves, each of them a second after the other.
    const [blunder, ...others] = pastBlundersIn(kept('one', game.entries, BEGAN));
    expect(others).toEqual([]);
    expect(blunder).toMatchObject({
      game: 'one',
      time: BEGAN + 5000,
      beginning: { opponent: { number: 1 }, strength: 1500 },
      cost: 'material',
    });
    expect(movesOf(blunder!.line)).toBe('e2e4 e7e5 g1f3 b8c6 f3g5');
    expect(blunder!.better.rest.map(makeUci)).toEqual(['f1b5']);
  });

  test('every blunder has its own time, also one that was taken back and made again', () => {
    const { entries } = doneAgain(knightHangs);
    const times = pastBlundersIn(kept('one', entries, BEGAN)).map(({ time }) => time);
    // After the first one come its evaluation and that it was taken back.
    expect(times).toEqual([BEGAN + 5000, BEGAN + 8000]);
  });

  test('those in a game from a file come right before its beginning, however long it is', () => {
    const { openedAs, evaluations } = knightHangsTwice('Nf3 Nf6 Ng1 Ng8 '.repeat(600));
    const entries = kept('one', [...openedAs('white'), ...evaluations]);
    const opened = entries.find(({ kind }) => kind === 'beginning')!.time;
    const [knight, pawn] = pastBlundersIn(entries).map(({ time }) => time - opened);
    expect(knight).toBeLessThan(pawn!);
    expect(pawn).toBeLessThan(0);
    expect(pawn).toBeCloseTo(0, -2);
  });

  test('it brings along what the engine has found in the game', () => {
    const [blunder] = pastBlundersIn(kept('one', knightHangs.entries, BEGAN));
    const { better, known, line } = blunder!;
    expect(known(better, 1_000_000)?.score).toEqual({ cp: 30 });
    expect(known(line, 1_000_000)?.score).toEqual({ cp: 420 });
    expect(known(line, 100_000)).toBeUndefined();
  });

  test('without a long look, nothing in it is a blunder', () => {
    const short = looked(
      upToTheBlunder,
      { cp: 30, moves: 'f1b5 a7a6' },
      { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
      100_000,
    );
    expect(pastBlundersIn(kept('one', short.entries, BEGAN))).toEqual([]);
  });

  describe('if somebody has changed the file that it comes from', () => {
    /** One of the evaluations says something else now. */
    const changed = (game: Game, at: number, change: (moves: string) => string): RecordedEntry[] =>
      kept('one', game.entries, BEGAN).map((entry) =>
        entry.kind !== 'evaluation'
          ? entry
          : {
              ...entry,
              found: entry.found.map((one, i) =>
                i === at ? { ...one, moves: change(one.moves) } : one,
              ),
            },
      );

    test.each([
      ['the best move', 0, /^\S+/],
      ['what may follow it', 0, /\S+$/],
      ['the reply to the blunder', 1, /^\S+/],
      ['what may follow that', 1, /\S+$/],
    ])('an evaluation with an impossible move does not count: %s', (_, at, which) => {
      const entries = changed(knightHangs, at, (moves) => moves.replace(which, 'b5b3'));
      expect(pastBlundersIn(entries)).toEqual([]);
    });

    test('nor does it before the first move of the game', () => {
      const first = looked(
        play(begin('white'), 'g2g4'),
        { cp: 30, moves: 'e2e4 e7e5' },
        { cp: 420, moves: 'e7e5 b1c3' },
      );
      expect(pastBlundersIn(kept('one', first.entries, BEGAN))).toHaveLength(1);
      expect(pastBlundersIn(changed(first, 0, () => 'b5b3'))).toEqual([]);
    });
  });
});

describe('at a halt', () => {
  const lost: Halt['lost'] = {
    kind: 'newSquare',
    says: 'newSquare',
    pieces: ['knight'],
    about: 38,
  };
  const missed: Halt['missed'] = {
    kind: 'winning',
    says: 'couldTake',
    pieces: ['pawn'],
    marks: [{ kind: 'circle', square: 36 }],
  };
  /** The player may go on before the reason is clear. */
  const early: Halt = { kind: 'halt', move: 'f3g5', cost: 'material' };
  const halt: Halt = { ...early, lost, missed };
  const halted = knightHangs.note(halt);

  test('the reason is known as well', () => {
    expect(found(play(halted.takeBack(), 'f1b5'))[0]).toMatchObject({ lost, missed });
    expect(found(knightHangs)[0]).not.toHaveProperty('lost');
  });

  test('a reason that one window has found stays, even if another one did not wait for it', () => {
    expect(found(halted.note(early))).toMatchObject([{ lost, missed }]);
  });

  test('of the same move twice, each keeps its own', () => {
    const [first, second] = found(doneAgain(halted).note(early));
    expect(first).toMatchObject({ lost, missed });
    expect(second).not.toHaveProperty('lost');
  });

  test('the reason stays with its move, even if the game has gone on in another window', () => {
    const other = looked(
      play(knightHangs.note(early).takeBack(), 'g2g4'),
      { cp: 30, moves: 'f1b5 a7a6' },
      { cp: 230, moves: 'd7d5 e4d5 d8d5 f1g2 c8g4 b1c3' },
    ).note({ kind: 'halt', move: 'g2g4', cost: 'worse' });
    const [knight, pawn] = found(other.note(halt));
    expect(knight).toMatchObject({ moves: 'e2e4 e7e5 g1f3 b8c6 f3g5', lost, missed });
    expect(pawn).toMatchObject({ moves: 'e2e4 e7e5 g1f3 b8c6 g2g4' });
    expect(pawn).toEqual(found(other)[1]);
  });

  test('the entry changes nothing on the board, and neither does a hint nor the solution', () => {
    for (const game of [
      halted,
      halted.note({ kind: 'hint' }),
      halted.note({ kind: 'solution' }),
      knightHangs,
    ]) {
      expect(game.line).toEqual(upToTheBlunder.line);
      expect(game.turn).toBe('opponent');
    }
  });

  test('a version of the app that knows none of these entries plays the same game', () => {
    const game = play(halted.note({ kind: 'hint' }).takeBack(), 'f1b5 a7a6').note({
      kind: 'solution',
    });
    const known = game.entries.filter(({ kind }) =>
      ['beginning', 'move', 'takenBack'].includes(kind),
    );
    expect(known.length).toBeLessThan(game.entries.length);
    expect(Game.of(known).line).toEqual(game.line);
  });
});
