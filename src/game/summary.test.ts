import { expect, test } from 'vitest';
import type { End, Entry, Halt, TakenBack } from './entry';
import { Game } from './game';
import { begin, kept, move, play, readIn } from './game.test-support';
import { fromLichess } from './pgn.test-support';
import { haltKinds, isUnfinished, summarize, summaryKinds, updated } from './summary';

const abandoned: End = { kind: 'end', by: 'abandoned' };
const draw: End = { kind: 'end', by: 'repetition' };
const takenBack: TakenBack = { kind: 'takenBack', ply: 0 };
const halt: Halt = { kind: 'halt', move: 'e2e4', cost: 'material' };

test('there is one summary for each game, and the latest game comes first', () => {
  const one = play(begin('white'), 'e2e4 e7e5').resign();
  const other = play(begin('black'), 'd2d4');
  // The storage gives them back in any order.
  const entries = [...kept('one', one.entries, 1000), ...kept('other', other.entries, 2000)];
  for (const all of [entries, entries.toReversed()]) {
    expect(summarize(all)).toMatchObject([
      { id: 'other', time: 2000, beginning: other.beginning, end: undefined },
      { id: 'one', time: 1000, beginning: one.beginning, end: one.end! },
    ]);
  }
});

test('when there is something new in one game, the list of the others can stay as it is', () => {
  const played = play(begin('white'), 'e2e4 e7e5');
  const games = ['first', 'second', 'third'].map((id, i) => kept(id, played.entries, i * 60_000));
  const list = summarize(games.flat());
  const ended = kept('second', played.resign().entries, 60_000);
  const now = updated(list, ended);
  expect(now).toEqual(summarize([...games[0]!, ...ended, ...games[2]!]));
  expect(now[1]).toMatchObject({ id: 'second', end: { by: 'resignation' } });
  expect(updated(list.slice(1), games[2]!)).toEqual(list);
});

test('nobody can say anything about a game whose beginning cannot be read', () => {
  const { entries } = play(begin('white'), 'e2e4 e7e5').resign();
  expect(summarize(kept('one', entries.slice(1)))).toEqual([]);
});

test('if two windows have recorded something at the same moment, the ids say what comes first', () => {
  const [beginning] = begin('white').entries;
  const both: Entry[] = [{ kind: 'takenBack', ply: 0 }, abandoned];
  const [first, takenBack, end] = kept('one', [beginning!, ...both]).map((entry) => ({
    ...entry,
    time: 1000,
  }));
  expect(summarize([end!, takenBack!, first!])).toMatchObject([{ end: abandoned }]);
  const other = { ...takenBack!, id: 'one 3' };
  expect(summarize([other, end!, first!])).toMatchObject([{ end: undefined }]);
});

test('an abandoned game that was played to its end in another window has that end', () => {
  const { entries, end } = play(begin('white'), 'f2f3 e7e5 g2g4 d8h4');
  const all = [...entries.slice(0, 3), abandoned, ...entries.slice(3)];
  expect(summarize(kept('one', all))).toMatchObject([{ end: end! }]);
});

test('it says the same about the end as the game itself, whatever has happened', () => {
  const backAndForth = 'g1f3 g8f6 f3g1 f6g8'.split(' ').map(move);
  const steps: ((game: Game) => readonly Entry[])[] = [
    // As far as they are possible
    (game) => backAndForth.reduce((before, one) => before.play(one, 1000), game).entries,
    (game) => game.takeBack().entries,
    (game) => game.resign().entries,
    ({ entries }) => [...entries, abandoned],
    ({ entries }) => [...entries, draw],
    ({ entries }) => [...entries, { kind: 'move', move: 'e2e4', duration: 1000 }],
  ];
  const ends = new Set<string | undefined>();
  // Every way to take four of these steps, one after the other
  for (let way = 0; way < steps.length ** 4; way++) {
    let game = play(begin('white'), 'e2e4 e7e5');
    for (let i = 0, rest = way; i < 4; i++, rest = Math.floor(rest / steps.length)) {
      const step = steps[rest % steps.length]!;
      game = Game.of(step(game));
    }
    const [summary] = summarize(kept('one', game.entries));
    const about = ({ end }: { end?: End | undefined }) => [end?.by, end?.winner];
    expect(about(summary!), JSON.stringify(game.entries)).toEqual(about(game));
    ends.add(game.end?.by);
  }
  expect(ends).toEqual(new Set([undefined, 'resignation', 'abandoned', 'repetition']));
});

test('the latest that it knows of a game is its end, or its beginning if it still goes on', () => {
  const { entries } = play(begin('white'), 'e2e4 e7e5');
  const latest = (...more: Entry[]) => summarize(kept('one', [...entries, ...more]))[0]!.latest;
  expect(latest()).toBe(0);
  expect(latest(halt)).toBe(0);
  expect(latest(draw)).toBe(3000);
  expect(latest(draw, takenBack)).toBe(0);
  // It went on in another window, and only the end there counts.
  expect(latest(abandoned, draw)).toBe(4000);
  expect(latest(draw, draw)).toBe(3000);
});

const hint: Entry = { kind: 'hint' };
const solution: Entry = { kind: 'solution' };
const next: Entry = { kind: 'move', move: 'g1f3', duration: 1000 };

test.each<[string, Entry[], string | undefined]>([
  ['nothing', [next, draw], undefined],
  ['a move that was taken back', [next, takenBack], 'takenBack'],
  ['a halt, and the player stays with their move', [halt, next, draw], undefined],
  ['something else after a halt', [halt, takenBack, next], 'replaced'],
  ['something else after a hint', [halt, hint, takenBack, next], 'replaced'],
  ['a hint, and the player stays with their move', [halt, hint, next, draw], undefined],
  ['the solution', [halt, solution, takenBack, next], 'solution'],
  ['the solution after a hint', [halt, hint, solution, next], 'solution'],
  ['the solution before anybody knew why the move was wrong', [solution, halt, next], 'solution'],
  ['a halt, and later a move that was taken back', [halt, next, takenBack], 'takenBack'],
  ['more than one thing', [takenBack, halt, solution, takenBack], 'takenBack'],
  ['a game that was over before', [draw, takenBack, next, draw], 'takenBack'],
])('it says what has helped the player first: %s', (_, more, help) => {
  const all = kept('one', [...play(begin('white'), 'e2e4').entries, ...more]);
  expect(summarize(all)[0]!.help).toBe(help);
  // The list of all games never gets to see the moves.
  const listed = all.filter(({ kind }) =>
    [...summaryKinds, ...haltKinds].some((one) => one === kind),
  );
  expect(listed.length).toBeLessThan(all.length);
  expect(summarize(listed)).toEqual(summarize(all));
});

test('a game from a file is as old as the first look at it from this side', () => {
  const [white, black] = [readIn(fromLichess, 'white'), readIn(fromLichess, 'black')];
  const all = [...white, black.at(-1)!, white.at(-1)!];
  // Its six other entries come first. After that, somebody has opened it three times.
  const seen = [7, 8, 9].map((count) => summarize(kept('one', all.slice(0, count), 1000))[0]!);
  expect(seen.map(({ beginning, time }) => [beginning.player, time])).toEqual([
    ['white', 7000],
    ['black', 8000],
    ['white', 7000],
  ]);
  for (const { end, latest, time } of seen) {
    expect(end).toMatchObject({ by: 'checkmate' });
    expect(latest).toBe(time);
  }
  // What is left of a file that was not read in to its end
  expect(summarize(kept('one', all.slice(0, 6)))).toEqual([]);
});

test('nobody can go on with a game from a file, even if its end is missing', () => {
  const entries = readIn(fromLichess, 'white').filter(({ kind }) => kind !== 'end');
  const [summary] = summarize(kept('one', entries));
  expect([summary!.end, isUnfinished(summary!)]).toEqual([undefined, false]);
});
