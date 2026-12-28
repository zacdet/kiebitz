import { expect, test } from 'vitest';
import type { End, Entry, RecordedEntry } from './entry';
import { Game } from './game';
import { begin, move, play } from './game.test-support';
import { summarize } from './summary';

/** The entries of a game the way they come out of the storage, one second after the other. */
const kept = (game: string, entries: readonly Entry[], from = 0): RecordedEntry[] =>
  entries.map((entry, i) => ({
    ...entry,
    version: 1,
    id: `${game} ${i}`,
    after: `${game} ${i - 1}`,
    game,
    time: from + i * 1000,
  }));

const abandoned: End = { kind: 'end', by: 'abandoned' };
const draw: End = { kind: 'end', by: 'repetition' };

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
