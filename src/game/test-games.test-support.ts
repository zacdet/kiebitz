import type { Color } from 'chessops/types';
import json from './test-games.json' with { type: 'json' };

/** Who plays test games: the opponents, by their numbers, and two others to compare them with. */
export type Contestant = number | 'anchor' | 'oneMove';

/** Two who play each other. */
export interface Pair {
  /** Who should get most of the points. */
  stronger: Contestant;
  weaker: Contestant;
}

/** What came of the test games. `pnpm opponents:measure` plays them and writes this down. */
export interface Table {
  /** Which version of the opponents has played. */
  version: number;
  engine: string;
  /** How everybody plays, see `fingerprint` in `scripts/test-games.ts`. */
  fingerprints: Record<string, string>;
  pairings: PairingResult[];
  /** What sets a careless opponent apart from one who does not know the game. */
  habits: Record<string, { takesBack: number; leavesQueen: number }>;
  /** Two whole games of every pairing, so that everybody has both colours once. */
  games: WrittenGame[];
}

export interface PairingResult extends Pair {
  /** What the stronger one got in each game, first with White and then with Black: 1, = or 0. */
  results: Record<Color, string>;
}

/** A whole game. With the same lot, the same two always play it again. */
export interface WrittenGame extends Record<Color, Contestant> {
  lot: string;
  moves: string;
}

export const table = json as Table;

/** How many points there are in results like "1=0". */
export const pointsIn = (results: string): number =>
  [...results].reduce((sum, one) => sum + (one === '=' ? 0.5 : Number(one)), 0);

/** A move that an opponent has made in one of the games that are written down. */
export interface KnownMove {
  opponent: number;
  lot: string;
  /** All moves before it, like "e2e4 e7e5". */
  before: string;
  /** The move of the opponent. */
  uci: string;
}

/**
 * At most so many moves that an opponent has made in these games, spread evenly over all of them. The
 * first one comes early in a game, where it may follow another rule than later on. The first move of
 * a game is never among them, so there is always one before it.
 */
export function knownMovesOf(opponent: number, count: number): KnownMove[] {
  const all = table.games.flatMap(({ lot, moves, white, black }) => {
    const own = moves.split(' ');
    return own.flatMap((uci, ply) =>
      ply > 0 && (ply % 2 ? black : white) === opponent
        ? [{ opponent, lot, before: own.slice(0, ply).join(' '), uci }]
        : [],
    );
  });
  return all.filter((_, i) => i % Math.ceil(all.length / count) === 0);
}
