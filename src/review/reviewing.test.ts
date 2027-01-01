import 'fake-indexeddb/auto';
import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { Line } from '../board/line';
import type { ComparingEngine, SharedEngine } from '../engine/engine';
import type { Entry, Evaluation, Halt } from '../game/entry';
import { Game } from '../game/game';
import { allMoves, begin, play } from '../game/game.test-support';
import { keptGame } from '../game/kept';
import { PastBlunders } from '../game/past-blunders';
import { BrowserStorage } from '../progress/browser-storage';
import { Progress } from '../progress/progress';
import type { Rest } from '../progress/rests';
import { isWorthTheWait } from '../why/ask';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { Reviewing, type Scene } from './reviewing';

/** What an engine finds after these moves, looking at so many positions. */
type Finds = (moves: string, nodes: number) => WrittenFinding | undefined;

/** Stands for the moves of a position that was never on the board. */
const UNMOVED = 'unmoved';

/** White gives away a knight, and Black takes it. */
const knight = 'e2e4 e7e5 g1f3 b8c6 f3g5';
const findsKnight: Finds = (moves) =>
  ({
    'e2e4 e7e5 g1f3 b8c6': { cp: 30, moves: 'f1b5 a7a6' },
    [knight]: { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
    [`${knight} d8g5`]: { cp: -420, moves: 'd2d4 g5g6' },
    [`${knight} d8g5 d2d4`]: { cp: 420, moves: 'g5g6 b1c3' },
  })[moves];

const countIn = (moves: string) => (moves ? moves.split(' ').length : 0);

const movesOf = (line: Line) => line.first().rest.slice(0, line.ply).map(makeUci).join(' ');

interface Options {
  /** The engine breaks down when it has to look at more positions than that. */
  most?: number;
  rest?: Rest;
}

/** Somebody looks at a game that is over. Where nobody says what the engine finds, all is equal. */
function open(
  game: Game,
  finds: Finds = () => undefined,
  { most = Infinity, rest = async () => {} }: Options = {},
) {
  /** What the engine was asked: after how many moves, and how many thousands of positions. */
  const asked: string[] = [];
  /** The same, and whatever else has happened to the engine in between. */
  const steps: string[] = [];
  let worked = 0;
  const engineOf = (sign: string): ComparingEngine => {
    const bestMoves: ComparingEngine['bestMoves'] = async (asks, _count, nodes, signal) => {
      // Nobody can find anything at a single position. It only loads the engine.
      const isLoading = nodes === 1;
      const position = asks instanceof Line ? asks.position : asks;
      const line = isLoading ? game.line.first() : lineAt(position);
      const what = `${sign}${line?.ply ?? UNMOVED} ${nodes / 1000}`;
      if (!isLoading) asked.push(what);
      steps.push(isLoading ? 'load' : what);
      // As with the real one, the start of a search counts as a quarter of a million.
      worked += 250_000 + nodes;
      await Promise.resolve();
      // Where the game is over, the real one finds nothing either.
      if (nodes > most || signal?.aborted || position.isEnd()) return [];
      const best = allMoves(position)[0]!;
      const moves = line ? movesOf(line) : UNMOVED;
      return [readFinding(finds(moves, nodes) ?? { cp: 0, moves: best })];
    };
    return { search: async (...ask) => (await bestMoves(ask[0], 1, ask[1], ask[2]))[0], bestMoves };
  };
  /** Whoever asks why a move was wrong does not say how the position has come up. */
  const lines = new Map(
    [game.line, ...game.own.map(({ line }) => line)]
      .flatMap((line) => line.steps())
      .map((line) => [makeFen(line.position.toSetup()), line]),
  );
  const lineAt = (position: Chess) => lines.get(makeFen(position.toSetup()));
  /** After how many searches the engine was unloaded. */
  const unloads: number[] = [];
  const unload = () => {
    unloads.push(asked.length);
    steps.push('unload');
    worked = 0;
  };
  const engine: SharedEngine = {
    ...engineOf('!'),
    inBackground: engineOf(''),
    get worked() {
      return worked;
    },
    unload,
  };
  const scenes: Scene[] = [];
  const kept: Evaluation[] = [];
  const reviewing = new Reviewing(
    game,
    engine,
    (scene) => scenes.push(scene),
    (entries) => kept.push(...entries),
    (milliseconds) => {
      steps.push(`rest ${milliseconds}`);
      return rest(milliseconds);
    },
  );
  return { asked, kept, reviewing, scenes, steps, unloads, latest: () => scenes.at(-1)! };
}

const settle = () => new Promise((done) => setTimeout(done));

/** Somebody looks at this game until nothing is open any more. */
async function reviewed(game: Game, finds?: Finds) {
  const { asked, kept, latest, reviewing, unloads } = open(game, finds);
  reviewing.start();
  await settle();
  return { asked, kept, reviewing, unloads, ...latest() };
}

let restarts = 0;

/** The same game after it was kept, with these entries, and the app has started again. */
async function reopened({ entries }: Game, kept: Entry[]): Promise<Game> {
  const storage = `restart ${restarts++}`;
  const start = () => new Progress(new BrowserStorage(storage), noDialogs).games;
  const games = start();
  await games.record('one', entries);
  await games.record('one', kept);
  return (await keptGame(start(), 'one'))!;
}

const noDialogs = { save: async () => {}, choose: async () => undefined };

test('the engine looks at every position once, and the curve grows with it', async () => {
  const { asked, reviewing, scenes } = open(play(begin('white'), 'e2e4 e7e5 g1f3').resign());
  reviewing.start();
  await settle();
  expect(asked).toEqual(['0 100', '1 100', '2 100', '3 100']);
  const known = scenes.map(
    ({ review }) => review.chances.filter((one) => one !== undefined).length,
  );
  expect(known.slice(0, 6)).toEqual([1, 1, 2, 3, 4, 4]);
  const complete = scenes.map(({ isComplete }) => isComplete);
  expect(complete.slice(0, 6)).toEqual([false, false, false, false, false, true]);
});

test('nobody asks the engine about a position in which the game is over', async () => {
  const mate = await reviewed(play(begin('white'), 'f2f3 e7e5 g2g4 d8h4'));
  expect(mate.asked.filter((one) => one.startsWith('4'))).toEqual([]);
  expect(mate.review.chances.at(-1)).toBe(0);
  const again = 'g1f3 g8f6 f3g1 f6g8';
  const repetition = await reviewed(play(begin('white'), `${again} ${again}`));
  expect(repetition.asked.filter((one) => one.startsWith('8'))).toEqual([]);
  expect(repetition.review.chances.at(-1)).toBe(50);
  expect(repetition.review.accuracy.white.game).toBeGreaterThan(98);
});

describe('what looks wrong gets a longer look', () => {
  /** After one of these moves, the position is worse for whoever has made it. */
  const game = play(begin('black'), 'e2e4 e7e5 g1f3 b8c6 f1b5').resign();
  /** After so many moves, White is so much better, at so many positions. */
  const finds =
    (scores: Record<number, number | [short: number, long: number]>): Finds =>
    (moves, nodes) => {
      const ply = countIn(moves);
      const { [ply]: score = 0 } = scores;
      const cp = Array.isArray(score) ? score[nodes > 100_000 ? 1 : 0] : score;
      const best = ['a2a3', 'a7a6'][ply % 2]!;
      return { cp: ply % 2 ? -cp : cp, moves: best };
    };

  test('from 8 points on, before and after the move, whoever has made it', async () => {
    // Every point is about eleven hundredths of a pawn here.
    const { asked, review } = await reviewed(game, finds({ 3: -100, 4: -100, 5: -100 }));
    expect(asked.slice(6)).toEqual(['2 1000', '3 1000']);
    expect(review.slips[3]).toBe('inaccuracy');
    expect((await reviewed(game, finds({ 3: -80, 4: -80, 5: -80 }))).asked).toHaveLength(6);
  });

  test('also if only a mate says so, but not for as long as the mate stays', async () => {
    // Black was lost anyway.
    const finds: Finds = (moves) => {
      const ply = countIn(moves);
      const best = ['a2a3', 'a7a6'][ply % 2]!;
      if (ply > 3) return { mate: ply % 2 ? -3 : 4, moves: best };
      return { cp: ply % 2 ? -999 : 999, moves: best };
    };
    const { asked, review } = await reviewed(game, finds);
    expect(asked.slice(6)).toEqual(['3 1000', '4 1000']);
    expect(review.slips.slice(4)).toEqual(['mistake', undefined]);
  });

  test('and that may be a reason to look at the next move for longer as well', async () => {
    const { asked, review } = await reviewed(game, finds({ 3: [-100, -220], 4: -100, 5: -100 }));
    expect(asked.slice(6)).toEqual(['2 1000', '3 1000', '4 1000']);
    expect(review.slips.slice(3, 5)).toEqual(['blunder', 'mistake']);
  });
});

describe('the blunders of the player', () => {
  /** White gives away a knight, and nobody has looked at that so far. */
  const game = play(begin('white'), `${knight} d8g5 d2d4`).resign();

  test('are there with the reply, the better move, what they cost and why', async () => {
    const { asked, blunders } = await reviewed(game, findsKnight);
    expect(blunders).toHaveLength(1);
    const [{ better, cost, isTakenBack, line, why }] = blunders as [(typeof blunders)[number]];
    expect([movesOf(line), movesOf(line.forward())]).toEqual([knight, `${knight} d8g5`]);
    expect(makeUci(better.rest[0]!)).toBe('f1b5');
    expect([cost, isTakenBack]).toEqual(['material', false]);
    expect(why?.lost?.says).toBe('newSquare');
    // A reason has to stand twice, so the last look is at twice as many positions.
    expect(asked.slice(-4)).toEqual(['4 1000', '5 1000', '4 2000', '5 2000']);
  });

  test('are all there before anybody knows why, and so are the numbers', async () => {
    const { latest, reviewing, scenes } = open(game, findsKnight);
    reviewing.start();
    await settle();
    const first = scenes.find(({ isComplete }) => isComplete)!;
    expect(first.blunders).toHaveLength(1);
    expect(first.blunders[0]!.why).toBeUndefined();
    expect(first.review).toEqual(latest().review);
    expect(latest().blunders[0]!.why).toBeDefined();
  });

  test('may be others than the counters say, because their strength decides', async () => {
    /** Two and a half pawns less are 20 points for Lichess, but not for everybody. */
    const finds: Finds = (moves) =>
      ({
        'e2e4 e7e5 a2a3': { cp: 230, moves: 'g8f6 b1c3' },
        'e2e4 e7e5 a2a3 a7a6': { cp: -230, moves: 'b1c3 g8f6' },
      })[moves];
    const at = async (strength: number) => {
      const quiet = play(begin('white', { strength }), 'e2e4 e7e5 a2a3 a7a6').resign();
      const { blunders, review } = await reviewed(quiet, finds);
      return [blunders.length, review.counters.white.blunder];
    };
    expect(await at(1300)).toEqual([0, 1]);
    expect(await at(1600)).toEqual([1, 1]);
  });

  test('are also those that have thrown away a win by ending the game in a draw', async () => {
    // The queen could give mate next to the king. Instead, she leaves Black without any move.
    const start = '7k/5K2/8/8/8/8/8/6Q1 w - - 0 1';
    const finds: Finds = (moves) => (moves ? undefined : { mate: 1, moves: 'g1g7' });
    const game = play(begin('white', { start }), 'g1g6');
    const { blunders, hasFailed, review } = await reviewed(game, finds);
    expect(blunders).toMatchObject([{ cost: 'draw', why: { missed: { says: 'mateAtOnce' } } }]);
    expect(review.chances.at(-1)).toBe(50);
    expect(hasFailed).toBe(false);
  });

  test('are also those that they have taken back, but these do not count', async () => {
    const better = play(play(begin('white'), knight).takeBack(), 'f1b5 a7a6').resign();
    const { blunders, review } = await reviewed(better, findsKnight);
    expect(blunders.map(({ isTakenBack, line }) => [movesOf(line), isTakenBack])).toEqual([
      [knight, true],
    ]);
    expect(review.counters.white.blunder).toBe(0);
    const again = play(play(begin('white'), knight).takeBack(), 'f3g5 d8g5').resign();
    expect((await reviewed(again, findsKnight)).blunders).toMatchObject([{ isTakenBack: false }]);
  });

  test('lead to a place in the game: to themselves, or to where it has gone another way', async () => {
    const placeOf = async (game: Game, finds = findsKnight) => {
      const { at } = (await reviewed(game, finds)).blunders[0]!;
      return [movesOf(at), movesOf(at.last()) === movesOf(game.line)];
    };
    expect(await placeOf(game)).toEqual([knight, true]);
    const once = play(begin('white'), knight).takeBack();
    expect(await placeOf(play(once, 'f1b5 a7a6').resign())).toEqual(['e2e4 e7e5 g1f3 b8c6', true]);
    // They may have taken back even more after that.
    expect(await placeOf(play(once.takeBack(), 'g1h3 b8c6 f1b5').resign())).toEqual([
      'e2e4 e7e5',
      true,
    ]);
    // Or it was the very first move.
    const finds: Finds = (moves) =>
      moves === 'g2g4' ? { cp: 420, moves: 'e7e5 a2a3' } : undefined;
    const other = play(play(begin('white'), 'g2g4').takeBack(), 'e2e4 e7e5').resign();
    expect(await placeOf(other, finds)).toEqual(['', true]);
  });

  test('have the reason that the game has found when it has stopped there', async () => {
    const lost: Halt['lost'] = { kind: 'newSquare', says: 'newSquare', pieces: ['knight'] };
    const halt: Halt = { kind: 'halt', move: 'f3g5', cost: 'material' };
    /** The game goes on after it has stopped there. */
    const after = (halt: Halt) =>
      reviewed(play(play(begin('white'), knight).note(halt), 'd8g5 d2d4').resign(), findsKnight);
    const known = await after({ ...halt, lost });
    expect(known.blunders[0]!.why).toEqual({ lost });
    known.reviewing.explain(known.blunders[0]!);
    await settle();
    expect(known.asked.filter((one) => one.endsWith(' 2000'))).toEqual([]);
    // The player may have gone on before the game has found one.
    expect((await after(halt)).blunders[0]!.why?.lost?.says).toBe('newSquare');
    // A newer version of the app may know reasons for which this one has neither words nor marks.
    const newer = { kind: 'fork', says: 'forks', pieces: ['knight'], marks: [{ kind: 'line' }] };
    const unknown = newer as unknown as Halt['missed'];
    const { asked, blunders } = await after({ ...halt, missed: unknown });
    expect(blunders[0]!.why).toEqual({});
    expect(asked.filter((one) => one.endsWith(' 2000'))).toEqual([]);
    expect((await after({ ...halt, lost, missed: unknown })).blunders[0]!.why).toEqual({ lost });
    // Nor can this one draw every mark that comes with a reason that it knows.
    const circle = { kind: 'circle', square: 42 } as const;
    const missed: Halt['missed'] = {
      kind: 'mate',
      says: 'mateAtOnce',
      pieces: [],
      marks: [circle],
    };
    const marks = [...newer.marks, circle] as (typeof circle)[];
    const more = await after({ ...halt, missed: { ...missed, marks } });
    expect(more.blunders[0]!.why).toEqual({ missed });
  });
});

describe('the next time', () => {
  const game = play(begin('white'), `${knight} d8g5 d2d4`).resign();

  test('nobody asks the engine any more, and everything is the same', async () => {
    const first = await reviewed(game, findsKnight);
    const second = await reviewed(await reopened(game, first.kept), findsKnight);
    expect(second.asked).toEqual([]);
    expect(second.review).toEqual(first.review);
    expect(second.blunders).toEqual(first.blunders);
    expect(second.kept).toEqual([]);
    expect(second.unloads, 'somebody else may still need it').toEqual([]);
  });

  test('an evaluation with an impossible move is as if it were missing, and the engine looks again', async () => {
    const first = await reviewed(game, findsKnight);
    // Somebody has changed a file. The first move, or one of those that may follow.
    const changes = [/^\S+/, /\S+$/].map(
      (which) => (moves: string) => moves.replace(which, 'b5b3'),
    );
    const asked: string[] = [];
    for (const [i, { nodes, found }] of first.kept.entries()) {
      for (const [j, { position, moves }] of found.entries()) {
        const without = structuredClone(first.kept);
        without[i]!.found.splice(j, 1);
        const missing = await reviewed(await reopened(game, without), findsKnight);
        for (const change of changes) {
          const kept = structuredClone(first.kept);
          kept[i]!.found[j]!.moves = change(moves);
          const what = `${nodes} ${position} ${change(moves)}`;
          const again = await reviewed(await reopened(game, kept), findsKnight);
          asked.push(...again.asked);
          expect(again.asked, what).toEqual(missing.asked);
          expect(again.review, what).toEqual(first.review);
          expect(again.blunders, what).toEqual(first.blunders);
          const later = await reviewed(await reopened(game, [...kept, ...again.kept]), findsKnight);
          expect(later.asked, what).toEqual([]);
          expect(later.blunders, what).toEqual(first.blunders);
        }
      }
    }
    // Nothing else says anything about the position at the start.
    expect(asked).toContain('0 100');
  });

  test('there is something to go on with even if the app has just been closed', async () => {
    const { kept, latest, reviewing } = open(game, findsKnight);
    reviewing.start();
    while (kept.length === 0) await Promise.resolve();
    expect(kept).toMatchObject([{ nodes: 100_000 }]);
    expect(latest().isComplete).toBe(false);
    // As soon as the numbers are final, all that they come from is kept, with or without a reason.
    while (!latest().isComplete) await Promise.resolve();
    expect(kept).toMatchObject([{ nodes: 100_000 }, { nodes: 1_000_000 }]);
    expect(latest().blunders[0]!.why).toBeUndefined();
  });

  test('all of it comes from one entry for each number of positions', async () => {
    const { kept } = await reviewed(game, findsKnight);
    expect(kept).toMatchObject([{ nodes: 100_000 }, { nodes: 1_000_000 }, { nodes: 2_000_000 }]);
  });

  test('the engine goes on where it was when the player has left', async () => {
    const { asked, kept, latest, reviewing } = open(game, findsKnight);
    reviewing.start();
    await Promise.resolve();
    while (asked.length < 3) await Promise.resolve();
    reviewing.leave();
    expect(latest()).toMatchObject({ isComplete: false, hasFailed: false });
    await settle();
    expect(asked).toEqual(['0 100', '1 100', '2 100']);
    const later = await reviewed(await reopened(game, kept), findsKnight);
    expect(later.asked.slice(0, 2)).toEqual(['2 100', '3 100']);
    expect(later.review).toEqual((await reviewed(game, findsKnight)).review);
  });
});

describe('a blunder that allows a mate', () => {
  const blunder = 'f2f3 e7e5 h2h3';
  const game = play(begin('white'), `${blunder} d8h4 g2g3 h4g3`);
  const finds =
    (unmoved: WrittenFinding): Finds =>
    (moves) =>
      ({
        'f2f3 e7e5': { cp: -65, moves: 'e2e3 d7d5 d2d4 b8c6' },
        [blunder]: { mate: 2, moves: 'd8h4 g2g3 h4g3' },
        [`${blunder} d8h4`]: { mate: -1, moves: 'g2g3 h4g3' },
        [`${blunder} d8h4 g2g3`]: { mate: 1, moves: 'h4g3' },
        [UNMOVED]: unmoved,
      })[moves];
  const quiet = finds({ cp: 131, moves: 'd7d5 e2e3' });

  test('has its reason only if the engine finds no mate without the move', async () => {
    const { asked, blunders } = await reviewed(game, quiet);
    expect(asked.filter((one) => one.startsWith(UNMOVED))).toEqual([`${UNMOVED} 1000`]);
    expect(blunders).toMatchObject([{ why: { lost: { says: 'heldOffMate' } } }]);

    const old = await reviewed(game, finds({ mate: 3, moves: 'd7d5 e2e3' }));
    expect(old.blunders).toMatchObject([{ why: { lost: undefined } }]);
  });

  test('keeps nothing about that, so the engine looks again the next time', async () => {
    const first = await reviewed(game, quiet);
    const others = ({ nodes, found }: Evaluation) => found.map((one) => [nodes, one.position]);
    const { kept } = await reviewed(game, finds({ mate: 3, moves: 'd7d5 e2e3' }));
    expect(first.kept.flatMap(others)).toEqual(kept.flatMap(others));
    expect(first.kept.flatMap(({ found }) => found).map(({ position }) => position)).not.toContain(
      'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 2',
    );
    const second = await reviewed(await reopened(game, first.kept), quiet);
    expect(second.asked).toEqual([`${UNMOVED} 1000`]);
    expect(second.blunders).toEqual(first.blunders);
    expect(second.kept).toEqual([]);
  });
});

describe('of two blunders', () => {
  // Later on, White gives away the queen as well.
  const before = `${knight} d8g5 d2d4 g5g6`;
  const twice = play(begin('white'), `${before} d1h5 g6h5`).resign();
  const finds: Finds = (moves, nodes) =>
    ({
      [before]: { cp: -400, moves: 'b1c3 g8f6' },
      [`${before} d1h5`]: { cp: 1400, moves: 'g6h5 b1c3 g8f6 c1e3 f8e7 a2a3' },
      [`${before} d1h5 g6h5`]: { cp: -1400, moves: 'b1c3 g8f6' },
    })[moves] ?? findsKnight(moves, nodes);

  test('the reason for the one that the player looks at comes before anything else', async () => {
    const { asked, latest, reviewing, scenes } = open(twice, finds);
    reviewing.start();
    while (!latest().blunders[1]) await Promise.resolve();
    reviewing.explain(latest().blunders[1]!);
    reviewing.explain(latest().blunders[1]!);
    await settle();
    // The mark stands for a search that somebody waits for. The engine lets it go first.
    const reasons = asked.filter((one) => one.endsWith(' 2000'));
    expect(reasons.sort()).toEqual(['!8 2000', '!9 2000', '4 2000', '5 2000']);
    expect(latest().blunders.every(({ why }) => why)).toBe(true);
    // Nobody has to wait for the other one.
    expect(scenes.some(({ blunders: [one, other] }) => !one?.why && other?.why)).toBe(true);
  });

  test('even that reason waits until the engine has started anew', async () => {
    const { kept } = await reviewed(twice, finds);
    const reasons = kept.at(-1);
    expect(reasons).toMatchObject({ nodes: 2_000_000 });
    const known = await reopened(twice, kept.slice(0, -1));
    let goOn = () => {};
    const rest = () => new Promise<void>((done) => (goOn = done));
    const { asked, latest, reviewing } = open(known, finds, { rest });
    reviewing.start();
    await settle();
    reviewing.explain(latest().blunders[1]!);
    await settle();
    // It rests before it loads the engine, and after that.
    for (let rests = 0; rests < 2; rests++) {
      expect(asked).toEqual([]);
      goOn();
      await settle();
    }
    expect(asked.slice(0, 2)).toEqual(['4 2000', '!8 2000']);
    expect(latest().blunders.every(({ why }) => why)).toBe(true);
  });

  test('only that reason tells whether it is worth waiting for the engine', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    onTestFinished(() => void vi.useRealTimers());
    const slow: Finds = (moves, nodes) => {
      vi.advanceTimersByTime(nodes / 100);
      return finds(moves, nodes);
    };
    await reviewed(twice, slow);
    expect(isWorthTheWait(), 'nobody has waited, and others may have gone first').toBe(true);
    const lookAtSecond = async (finds: Finds) => {
      const { latest, reviewing } = open(twice, finds);
      reviewing.start();
      while (!latest().blunders[1]) await Promise.resolve();
      reviewing.explain(latest().blunders[1]!);
      await settle();
    };
    await lookAtSecond(slow);
    expect(isWorthTheWait()).toBe(false);
    await lookAtSecond(finds);
    expect(isWorthTheWait()).toBe(true);
  });
});

test('a blunder that nobody knew of before the review comes again with the other mistakes', async () => {
  const { games } = new Progress(new BrowserStorage('found in the review'), noDialogs);
  const game = play(begin('white'), knight).resign();
  await games.record('one', game.entries);
  const past = new PastBlunders(games);
  expect((await past.look()).blunders).toEqual([]);
  const { kept } = await reviewed(game, findsKnight);
  await games.record('one', kept);
  const position = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  expect((await past.look()).blunders).toMatchObject([{ game: 'one', position }]);
});

describe('the engine is unloaded', () => {
  /** Every move is a blunder, and the pawns on the left could always move instead. */
  const moves =
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 ' +
    'h2h3 h7h6 b1d2 c8e6 c4b3 d8d7 d2f1 a8d8 f1g3 e6b3';
  const wild = play(begin('white'), moves).resign();
  const finds: Finds = (moves) => ({ cp: 150, moves: ['a2a3', 'a7a6'][countIn(moves) % 2]! });

  test('first, before it has worked for long, and at the end', async () => {
    const { asked, unloads } = await reviewed(wild, finds);
    expect(asked.filter((one) => one.endsWith(' 100'))).toHaveLength(21);
    expect(asked.filter((one) => one.endsWith(' 1000'))).toHaveLength(21);
    // To load it is a search as well. With that, these are a quarter of a million, 7.35 and 11.25.
    expect(unloads.slice(0, 2)).toEqual([0, 21 + 9]);
    expect(unloads.at(-1)).toBe(asked.length);
  });

  test('and loaded again before anybody needs it, with a rest before and after that', async () => {
    // So WebKit clears up in between. Each of these takes the most memory for a moment.
    const anew = ['unload', 'rest 1500', 'load', 'rest 1000'];
    const { asked, reviewing, steps } = open(wild, finds);
    reviewing.start();
    await settle();
    expect(steps.slice(0, 5)).toEqual([...anew, '0 100']);
    expect(steps.slice(4 + 30, 4 + 30 + 5)).toEqual([...anew, asked[30]]);
  });
});

describe('the review says so', () => {
  test('if the engine does not work, and does not wait after that', async () => {
    const game = play(begin('white'), 'e2e4 e7e5').resign();
    const { latest, reviewing, steps } = open(game, undefined, { most: 0 });
    reviewing.start();
    await settle();
    expect(latest()).toMatchObject({ isComplete: false, hasFailed: true });
    expect(steps.filter((one) => one.startsWith('rest'))).toHaveLength(1);
  });

  test('if it breaks down before there is a reason', async () => {
    const game = play(begin('white'), `${knight} d8g5 d2d4`).resign();
    const { latest, reviewing } = open(game, findsKnight, { most: 1_000_000 });
    reviewing.start();
    await settle();
    expect(latest()).toMatchObject({ isComplete: true, hasFailed: true });
    expect(latest().blunders).toMatchObject([{ cost: 'material' }]);
    expect(latest().blunders[0]!.why).toBeUndefined();
  });
});
