import { expect, test, vi } from 'vitest';
import type { Entry } from '../game/entry';
import { Game } from '../game/game';
import { begin, finished, foolsMate, kept, play, readIn } from '../game/game.test-support';
import { fromLichess } from '../game/pgn.test-support';
import { summarize, type Summary } from '../game/summary';
import { suitableFor } from '../game/suitable';
import { eloOf, whyNotCounted } from './elo';
import { range } from './rating';
import { normal, randomNumbers } from './simulated-player';

// Some of these take a second or two, but the computer may be busy with something else.
vi.setConfig({ testTimeout: 120_000 });

/** A game against an opponent whose strength was measured. */
const against = (number: number, version = 1) =>
  begin('white', { opponent: { number, version }, halts: true });

const thirdTime = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8';
const abandoned: Entry = { kind: 'end', by: 'abandoned' };
const halt: Entry = { kind: 'halt', move: 'g2g4', cost: 'mate' };

/** The game goes on with these entries, whatever the board says about it. */
const followedBy = (game: Game, ...entries: Entry[]) => Game.of([...game.entries, ...entries]);

/** White stops at the blunder that lets Black give mate. */
const stopped = followedBy(play(against(3), 'f2f3 e7e5 g2g4'), halt);

test.each<[string, Game, string | undefined]>([
  ['that was lost', play(against(3), foolsMate), undefined],
  ['that was drawn', play(against(3), thirdTime), undefined],
  ['in which the player has given up', play(against(3), 'e2e4 e7e5').resign(), undefined],
  ['in which they stay with a blunder', play(stopped, 'd8h4'), undefined],
  ['in which they do so after a hint', play(stopped.note({ kind: 'hint' }), 'd8h4'), undefined],
  ['against a provisional opponent', play(against(3, 0), foolsMate), 'opponent'],
  ['against an opponent from a newer version', play(against(3, 99), foolsMate), 'opponent'],
  ['against nobody of the eight', play(against(9), foolsMate), 'opponent'],
  ['with a move taken back', play(against(3), 'e2e4 e7e5').takeBack().resign(), 'takenBack'],
  ['with the solution', stopped.note({ kind: 'solution' }).resign(), 'solution'],
  ['in which they play something else', stopped.takeBack().resign(), 'replaced'],
  ['that was abandoned', followedBy(play(against(3), 'e2e4 e7e5'), abandoned), 'abandoned'],
  ['that still goes on', play(against(3), 'e2e4 e7e5'), 'goesOn'],
  // Its players have an Elo on another scale.
  ['from a file', Game.of(readIn(fromLichess, 'white')), 'readIn'],
])('whether a game counts, and if not, why: a game %s', (_, game, why) => {
  const [summary] = summarize(kept('one', game.entries));
  expect(whyNotCounted([summary!])).toEqual([why]);
});

/** The number of the opponent, and how many points the player has got. */
type Played = readonly [opponent: number, points: 0 | 0.5 | 1];

/** These games, the latest first. */
const summariesOf = (games: readonly Played[]): Summary[] =>
  summarize(
    games.flatMap(([number, points], i) => {
      const game =
        points === 0.5 ? play(against(number), thirdTime) : finished(number, points === 1, 1);
      return kept(`g${i}`, game.entries, i * 60_000);
    }),
  );

/** How strong the opponents of version 1 are, and the standard errors of that. */
const opponents = [
  [-44, 38],
  [381, 32],
  [816, 24],
  [1280, 10],
  [1567, 11],
  [1900, 20],
  [2203, 25],
  [3243, 247],
] as const;

/**
 * The same by brute force, with nothing from the code under test: how likely the points are for
 * every Elo from -2000 to 5000, where a draw is half a win and half a loss. The true strengths of
 * the opponents are not known, so that is averaged over all of them in steps of a quarter of a
 * standard deviation. Before the first game, an Elo of 1000 is the most likely, with a standard
 * deviation of 500.
 */
function search(games: readonly Played[]): { elo: number; error: number } {
  const steps = Array.from({ length: 41 }, (_, i) => (i - 20) / 4);
  const weights = steps.map((step) => Math.exp((-step * step) / 2));
  const total = weights.reduce((sum, weight) => sum + weight);
  const likelihood = (own: number) =>
    games.reduce(
      (sum, [number, points]) => {
        const [elo, error] = opponents[number - 1]!;
        const wins = steps.reduce(
          (wins, step, i) => wins + weights[i]! / (1 + 10 ** ((elo + step * error - own) / 400)),
          0,
        );
        const chance = wins / total;
        return sum + points * Math.log(chance) + (1 - points) * Math.log(1 - chance);
      },
      -(((own - 1000) / 500) ** 2) / 2,
    );
  const all = Array.from({ length: 7001 }, (_, i) => likelihood(i - 2000));
  const at = all.indexOf(Math.max(...all));
  // How sharp the peak is tells how well the Elo is known.
  const bend = all[at - 1]! - 2 * all[at]! + all[at + 1]!;
  return { elo: at - 2000, error: 1 / Math.sqrt(-bend) };
}

const times = (count: number, ...games: Played[]) => Array.from({ length: count }, () => games);

test.each<[string, Played[]]>([
  ['one win', [[1, 1]]],
  ['one loss', [[1, 0]]],
  ['one draw', [[4, 0.5]]],
  ['nothing but wins', times(10, [6, 1]).flat()],
  ['nothing but losses', times(10, [2, 0]).flat()],
  ['nothing but draws', times(10, [5, 0.5]).flat()],
  ['wins against the strongest', times(5, [8, 1]).flat()],
  ['losses against the easiest', times(5, [1, 0]).flat()],
  ['some of everything', times(6, [3, 1], [4, 0], [4, 0.5], [3, 1], [5, 0]).flat()],
])('the Elo and its standard error are those a search finds: %s', (_, games) => {
  const expected = search(games);
  const { elo, error, count } = eloOf(summariesOf(games));
  // The search only looks at whole numbers. How strong the last opponent is, is so uncertain that
  // the three points at which the app looks are a little coarse. Nobody would notice that.
  const isLast = games.some(([number]) => number === 8);
  const most = isLast ? expected.error / 10 : 1;
  expect(Math.abs(elo - expected.elo), `${elo}, not ${expected.elo}`).toBeLessThan(most);
  expect(Math.abs(error / expected.error - 1), `${error}, not ${expected.error}`).toBeLessThan(
    isLast ? 0.1 : 0.005,
  );
  expect(count).toBe(games.length);
});

test('before the first game that counts, nothing is known', () => {
  expect(eloOf([])).toEqual({ elo: 1000, error: 500, count: 0 });
  const goesOn = summarize(kept('one', play(against(3), 'e2e4 e7e5').entries));
  expect(eloOf(goesOn)).toEqual(eloOf([]));
});

test('what does not count changes nothing', () => {
  const counted = summariesOf([
    [3, 1],
    [4, 0],
    [4, 0.5],
  ]);
  const games = [
    play(against(1, 0), foolsMate).entries,
    play(against(8), foolsMate).takeBack().resign().entries,
    readIn(fromLichess, 'black'),
  ];
  const others = games.flatMap((entries, i) => summarize(kept(`x${i}`, entries)));
  expect(whyNotCounted(others)).toEqual(['opponent', 'takenBack', 'readIn']);
  const [other, another, last] = others;
  expect(eloOf([other!, ...counted.slice(0, 2), another!, ...counted.slice(2), last!])).toEqual(
    eloOf(counted),
  );
});

test('only the latest 50 games that count do so, because players change', () => {
  const [wins, losses] = [times(50, [4, 1]).flat(), times(50, [2, 0]).flat()];
  const given = summarize(kept('x', followedBy(against(3), abandoned).entries));
  const latest = summariesOf([...losses, ...wins]);
  expect(eloOf([...given, ...latest])).toEqual(eloOf(summariesOf(wins)));
  expect(whyNotCounted([...given, ...latest])).toEqual([
    'abandoned',
    ...Array(50).fill(undefined),
    ...Array(50).fill('old'),
  ]);
  expect(eloOf(latest).count).toBe(50);
  expect(eloOf(summariesOf([...wins, ...losses]))).toEqual(eloOf(summariesOf(losses)));
});

test('a game whose date lies in the future does not count until then, and takes no place', () => {
  const games = summariesOf([...times(50, [4, 1]).flat(), [1, 0]]);
  const { time } = games[0]!;
  expect(whyNotCounted(games, time - 1)).toEqual(['future', ...Array(50).fill(undefined)]);
  expect(eloOf(games, time - 1)).toEqual(eloOf(games.slice(1)));
  expect(whyNotCounted(games, time)).toEqual([...Array(50).fill(undefined), 'old']);
  // It may be over by then. But whatever else is wrong with a game still will be.
  const others = [against(3), followedBy(against(3), abandoned)];
  const reasons = others.map(({ entries }) =>
    whyNotCounted(summarize(kept('x', entries, time)), time - 1),
  );
  expect(reasons).toEqual([['future'], ['abandoned']]);
});

test('the range contains the true strength of players whom the app gives their opponents', () => {
  const random = randomNumbers(7);
  const players = 2000;
  // One game is as good as another with the same opponent and the same points.
  const games = Object.fromEntries(
    opponents.flatMap((_, i) =>
      ([0, 0.5, 1] as const).map((points) => {
        const played = [i + 1, points] as const;
        return [`${played}`, summariesOf([played])[0]!];
      }),
    ),
  );
  /** After so many games: how many ranges contain the strength, and how wide all are together. */
  const after = new Map([5, 20, 50].map((count) => [count, { contained: 0, width: 0 }]));
  for (let player = 0; player < players; player++) {
    const own = 600 + 1600 * random();
    // Nobody knows exactly how strong the opponents are. That stays the same for all games.
    const theirs = opponents.map(([elo, error]) => elo + error * normal(random));
    const played: Summary[] = [];
    while (played.length < 50) {
      const { opponent } = suitableFor([], played);
      const chance = 1 / (1 + 10 ** ((theirs[opponent - 1]! - own) / 400));
      // About as rare as in the test games of opponents 4 to 7
      const drawn = 0.1 * Math.min(chance, 1 - chance);
      const luck = random();
      const points = luck < chance - drawn ? 1 : luck < chance + drawn ? 0.5 : 0;
      played.unshift(games[`${[opponent, points]}`]!);
      const sum = after.get(played.length);
      if (!sum) continue;
      const { elo, error } = eloOf(played);
      const reach = range({ error });
      if (Math.abs(own - elo) <= reach) sum.contained++;
      sum.width += 2 * reach;
    }
  }
  // The ticket asks for 0.9 after 20 games. It should be 19 of 20 cases.
  for (const count of [20, 50]) {
    expect(after.get(count)!.contained / players, `${count} games`).toBeGreaterThan(0.93);
    expect(after.get(count)!.contained / players, `${count} games`).toBeLessThan(0.965);
  }
  // CONTRIBUTING.md names these.
  for (const [count, width] of [
    [5, 800],
    [20, 350],
    [50, 210],
  ] as const) {
    expect(Math.abs(after.get(count)!.width / players - width), `${count} games`).toBeLessThan(5);
  }
});
