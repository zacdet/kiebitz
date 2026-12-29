import 'fake-indexeddb/auto';
import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { expect, test } from 'vitest';
import type { Line } from '../board/line';
import type { ComparingEngine, SharedEngine } from '../engine/engine';
import { Attempt } from '../exercise/attempt';
import { rest, watch } from '../exercise/attempt.test-support';
import { askInstead } from '../exercise/instead';
import { supplyOf } from '../exercise/supply.test-support';
import aftermath from '../i18n/de/aftermath';
import halt from '../i18n/de/halt';
import why from '../i18n/de/why';
import { dueNow, mistakes } from '../practice/mistakes';
import { mistakesRound } from '../practice/rounds';
import { BrowserStorage } from '../progress/browser-storage';
import { toFile } from '../progress/file';
import { Progress } from '../progress/progress';
import { text } from '../progress/storage.checks';
import { Reviewing, type OwnBlunder } from '../review/reviewing';
import { following } from '../session/round';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { sentence } from '../why/sentence';
import type { PastBlunder } from './blunders';
import type { Halt } from './entry';
import type { Game } from './game';
import { allMoves, begin, kept, looked, move, play } from './game.test-support';
import { describeHalt, whyHalt } from './halt-wording';
import { Halting } from './halting';
import { keptGame } from './kept';
import { PastBlunders } from './past-blunders';
import { Playing } from './playing';

// A halt that only a newer version of the app understands, all the way: into this one with a file,
// onto every board that says why the blunder was wrong, and out again with the next file.

/** A blunder of White, and what the engine finds before and after it. */
interface Example {
  moves: string;
  before: WrittenFinding;
  after: WrittenFinding;
}

/** The queen takes the knight. This version could say so itself. */
const knight: Example = {
  moves: 'e2e4 e7e5 g1f3 b8c6 f3g5',
  before: { cp: 30, moves: 'f1b5 a7a6' },
  after: { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
};

/** Nothing falls here, and no version has a sentence for it. */
const quiet: Example = {
  moves: 'e2e4 e7e5 g2g4',
  before: { cp: 20, moves: 'g1f3 b8c6' },
  after: { cp: 230, moves: 'd7d5 e4d5 d8d5 g1f3 b8c6 f1g2' },
};

/** The opponent gives mate. That much, every version can say. */
const mated: Example = {
  moves: 'f2f3 e7e5 g2g4',
  before: { cp: 20, moves: 'd2d4 e5d4' },
  after: { mate: 1, moves: 'd8h4' },
};

/** A reason for which this version has neither words nor marks. */
const fork = {
  kind: 'fork',
  says: 'forks',
  pieces: ['knight', 'queen', 'rook'],
  marks: [{ kind: 'line', squares: [42, 59] }],
};

const texts = { halt, aftermath, why };

/** An engine that knows these two positions. Everywhere else, both sides stand equally well. */
function engineFor({ before, after }: Example, game: Game): SharedEngine {
  const { line } = game.own.at(-1)!;
  const keyOf = (position: Chess) => makeFen(position.toSetup());
  const known = new Map([
    [keyOf(line.back().position), before],
    [keyOf(line.position), after],
  ]);
  const find = async (position: Chess) =>
    position.isEnd()
      ? undefined
      : readFinding(known.get(keyOf(position)) ?? { cp: 0, moves: allMoves(position)[0]! });
  const comparing: ComparingEngine = {
    search: find,
    bestMoves: async (asks) => {
      const found = await find('position' in asks ? (asks as Line).position : asks);
      return found ? [found] : [];
    },
  };
  return { ...comparing, inBackground: comparing, unload: () => {} };
}

const settle = () => new Promise((done) => setTimeout(done));

/** What stands next to the better move, and the arrows there. */
const atSolution = (halting: Halting) => ({
  cost: describeHalt(halting, texts).split('\n')[0],
  says: whyHalt(halting, texts),
  marks: halting.marks,
});

/** The player comes back to where the game has stopped, and asks for the solution. */
async function atTheHalt(game: Game, engine: SharedEngine) {
  let halting: Halting | undefined;
  const playing = new Playing(game, engine, (scene) => (halting = scene.halt));
  playing.start();
  await settle();
  playing.takeBack();
  const before = whyHalt(halting!, texts);
  playing.reveal();
  playing.leave();
  return { before, ...atSolution(halting!) };
}

/** The player looks back on the game, and chooses the blunder. */
async function inReview(game: Game, engine: SharedEngine) {
  let blunders: readonly OwnBlunder[] = [];
  const reviewing = new Reviewing(
    game,
    engine,
    (scene) => (blunders = scene.blunders),
    () => {},
    async () => {},
  );
  reviewing.start();
  await settle();
  reviewing.leave();
  const [blunder] = blunders;
  return atSolution(Halting.at(blunder!).decide(blunder!.why!).reveal());
}

/** The player makes the same blunder again in a round of their mistakes, and then a better move. */
async function inRound(blunder: PastBlunder, engine: SharedEngine) {
  let attempt = rest(Attempt.atBlunder(blunder));
  const { question } = attempt;
  if (question) {
    const { signal } = new AbortController();
    const tell = (answer?: Parameters<Attempt['answer']>[0]) => (attempt = attempt.answer(answer));
    await askInstead(blunder, engine)(question, signal, tell);
  }
  const { cost } = watch(attempt.play(blunder.line.lastMove!)).find(({ cost }) => cost)!;
  const [solution] = watch(attempt.play(blunder.better.forward().lastMove!));
  return {
    cost: aftermath[cost!],
    says: sentence(solution!.why!.reason!, why),
    marks: solution!.marks,
  };
}

test.each<[string, Example, object, string, string?]>([
  ['what the player has missed', knight, { missed: fork }, 'Das kostet Material'],
  ['what the blunder loses', knight, { lost: fork }, 'Das kostet Material'],
  ['what the blunder costs', quiet, { cost: 'tempo' }, 'Deine Stellung wird schlechter'],
  [
    'why the opponent can give mate',
    mated,
    { cost: 'mate', lost: fork },
    'Das führt zum Matt',
    'Nach deinem Zug setzt der Gegner matt.',
  ],
])('only a newer version knows %s', async (what, example, news, cost, inMistakes) => {
  const { moves, before, after } = example;
  const blunder = moves.split(' ').at(-1)!;
  const halt = { kind: 'halt', move: blunder, cost: 'material', ...news } as unknown as Halt;
  const stopped = looked(play(begin('white', { halts: true }), moves), before, after).note(halt);
  const over = play(stopped, after.moves.split(' ')[0]!).resign();
  const entries = [...kept('stopped', stopped.entries), ...kept('over', over.entries)];
  const first = toFile(
    [],
    entries.map((entry) => ({ ...entry, device: 'another' })),
  );

  let next = '';
  const progress = new Progress(new BrowserStorage(what), {
    choose: async () => new Blob([first]),
    save: async (_, content) => void (next = await text(content)),
  });
  expect(await progress.readIn()).toEqual({ results: 0, games: 2 });
  expect(await progress.readIn(), 'the second time, nothing is new').toEqual({
    results: 0,
    games: 0,
  });

  const engine = engineFor(example, stopped);
  // The best move has its arrow, and there is nothing else to see.
  const { from, to } = move(before.moves.split(' ')[0]!);
  const unsure = { cost, says: 'Grund nicht sicher', marks: [{ kind: 'arrow', from, to }] };
  const { games } = progress;
  expect(await atTheHalt((await keptGame(games, 'stopped'))!, engine)).toEqual({
    ...unsure,
    before: 'Grund nicht sicher',
  });
  expect(await inReview((await keptGame(games, 'over'))!, engine)).toEqual(unsure);

  const past = new PastBlunders(games, async () => {});
  const due = dueNow(mistakes([], await past.look()), Date.now());
  const supply = supplyOf([]);
  const round = await mistakesRound(due, 'a', supply, past);
  const step = await following(round!, [], supply);
  if (!step || !('blunder' in step)) throw new Error('There is no blunder in the round');
  expect(makeUci(step.blunder.line.lastMove!)).toBe(blunder);
  expect(await inRound(step.blunder, engine)).toEqual({
    ...unsure,
    says: inMistakes ?? unsure.says,
  });

  await progress.save();
  const halts = first.split(/,?\n/).filter((line) => line.includes('"kind":"halt"'));
  expect(halts).toHaveLength(2);
  for (const halt of halts) expect(next, 'letter by letter').toContain(halt);
});
