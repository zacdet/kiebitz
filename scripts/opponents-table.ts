/** Who plays test games against whom, and what the table says about them. */
import type { Color } from 'chessops/types';
import { opposite } from 'chessops/util';
import { opponents } from '../src/game/opponents';
import type { Strength, Strengths } from '../src/game/strength';
import {
  pointsIn,
  type Contestant,
  type Pair,
  type PairingResult,
  type Table,
} from '../src/game/test-games.test-support';
import { strengthsFrom } from './scale';
import { habitsIn, type TestGame } from './test-games';

export interface Pairing extends Pair {
  /** How many games they play with each colour. */
  games: number;
}

/**
 * All play against their neighbours. The more games they play, the better it is known how far they
 * are apart. The strongest opponent thinks for a long time and hardly ever loses anyway.
 */
export const pairings: readonly Pairing[] = [
  { stronger: 'oneMove', weaker: 1, games: 500 },
  { stronger: 2, weaker: 1, games: 500 },
  { stronger: 3, weaker: 2, games: 500 },
  { stronger: 4, weaker: 3, games: 500 },
  { stronger: 'anchor', weaker: 4, games: 500 },
  { stronger: 5, weaker: 'anchor', games: 500 },
  { stronger: 5, weaker: 4, games: 500 },
  { stronger: 6, weaker: 5, games: 500 },
  { stronger: 7, weaker: 6, games: 500 },
  { stronger: 8, weaker: 7, games: 100 },
];

/** A game that has to be played. */
export interface GameToPlay extends Pair {
  /** What the stronger one plays with. */
  colour: Color;
  /** Which of their games with these colours it is, from 0 on. */
  index: number;
  /** No other game has the same one. */
  lot: string;
}

/** All games of these pairings. Those to try something out have other lots, so they never count. */
export const gamesToPlay = (all: readonly Pairing[], isTrial = false): GameToPlay[] =>
  all.flatMap(({ stronger, weaker, games }) =>
    (['white', 'black'] as const).flatMap((colour) =>
      Array.from({ length: games }, (_, index) => {
        const lot = `${isTrial ? 'trial ' : ''}${stronger}-${weaker} ${colour} ${index}`;
        return { stronger, weaker, colour, index, lot };
      }),
    ),
  );

/** Who plays with which colour. */
export const sidesOf = ({ stronger, weaker, colour }: GameToPlay): Record<Color, Contestant> =>
  colour === 'white' ? { white: stronger, black: weaker } : { white: weaker, black: stronger };

/** What the table says about these games. */
export function tableOf(
  played: readonly (GameToPlay & TestGame)[],
): Pick<Table, 'pairings' | 'habits' | 'games'> {
  const pairings = Map.groupBy(played, ({ stronger, weaker }) => `${stronger}-${weaker}`);
  const sides = played.flatMap(({ stronger, weaker, colour, moves }) => {
    const habits = habitsIn(moves);
    return [
      { who: stronger, ...habits[colour] },
      { who: weaker, ...habits[opposite(colour)] },
    ];
  });
  const habits = [...Map.groupBy(sides, ({ who }) => who)].map(([who, own]) => {
    const sum = (count: (one: (typeof own)[number]) => number) =>
      own.reduce((all, one) => all + count(one), 0);
    const takesBack = sum((one) => one.takesBack.did) / sum((one) => one.takesBack.could);
    const leavesQueen = sum((one) => Number(one.leavesQueen)) / own.length;
    return [who, { takesBack: rounded(takesBack), leavesQueen: rounded(leavesQueen) }];
  });
  return {
    pairings: [...pairings.values()].map((own) => {
      const results = (colour: Color) =>
        own
          .filter((one) => one.colour === colour)
          .map(({ winner }) => (!winner ? '=' : winner === colour ? '1' : '0'))
          .join('');
      const { stronger, weaker } = own[0]!;
      return { stronger, weaker, results: { white: results('white'), black: results('black') } };
    }),
    habits: Object.fromEntries(habits),
    games: played
      .filter(({ index }) => index === 0)
      .map((one) => ({ ...sidesOf(one), lot: one.lot, moves: one.moves })),
  };
}

const rounded = (share: number) => Math.round(1000 * share) / 1000;

/**
 * How strong everybody is, by all of these pairings together. The lowest `Skill Level` of Stockfish
 * has the number that its developers give it, and all others are counted from there. If that one is
 * wrong, so are all of them, by the same amount. The errors do not know about it.
 */
export function strengthsIn(results: readonly PairingResult[]): Map<Contestant, Strength> {
  const encounters = results.map(({ stronger, weaker, results: { white, black } }) => {
    const all = white + black;
    return [stronger, weaker, pointsIn(all), all.length] as const;
  });
  return strengthsFrom<Contestant>(encounters, { who: 'anchor', elo: 1320 });
}

/**
 * The strengths of every version, with those that belong to this one. The older ones stay, because
 * there may be games against them.
 */
export const withStrengths = (
  older: Strengths,
  version: number,
  found: ReadonlyMap<Contestant, Strength>,
): Strengths => ({
  ...older,
  [version]: opponents.map((_, i) => {
    const { elo, error } = found.get(i + 1)!;
    return { elo: Math.round(elo), error: Math.round(error) };
  }),
});

/**
 * Whether the opponents need another version before they are measured. Games against the version in
 * the table count with the strengths of then, so nobody may play differently under the same number.
 */
export const needsNewVersion = (
  written: Pick<Table, 'version' | 'engine' | 'fingerprints'>,
  today: Pick<Table, 'version' | 'engine' | 'fingerprints'>,
): boolean =>
  written.version === today.version &&
  (written.engine !== today.engine ||
    opponents.some((_, i) => written.fingerprints[i + 1] !== today.fingerprints[i + 1]));
