import { INITIAL_FEN } from 'chessops/fen';
import { COLORS, type Color } from 'chessops/types';
import { endForPlayer, type EndForPlayer, type Summary } from '../game/summary';
import type { Opening } from '../openings/openings';

/** An opening that a player has had with one side, and what has come of it. */
export interface OwnOpening extends Record<EndForPlayer, number> {
  /** Its English name without the variations */
  family: string;
  /** All games that have begun with it, the latest one first */
  games: Summary[];
  /**
   * The winning chances of the player when it was over, from 0 to 100, on average, and for how many of
   * the games they are known. Nothing, if that is none of them.
   */
  afterwards?: { chances: number; games: number };
  /** Where most of these games have become this opening for good */
  since: Opening['since'];
}

/** What a game has begun with. */
export interface Begun {
  opening: Opening;
  /** The winning chances of the player when the opening was over, if they are known */
  chances?: number;
}

/**
 * Whether the opening of a game counts. Nobody knows what has come of it before the game is over,
 * and from another position than the usual one there is no opening.
 */
export const hasOpening = ({ beginning, end }: Summary): boolean =>
  !!end && beginning.start === INITIAL_FEN;

/**
 * The openings that a player has had with each side, the most frequent ones first. The games have to
 * come with the latest one first. Those of which nobody knows yet what they have begun with are left
 * out.
 */
export function ownOpenings(
  games: readonly Summary[],
  begunWith: (game: string) => Begun | undefined,
): Record<Color, OwnOpening[]> {
  const begun = games.filter(hasOpening).flatMap((game) => {
    const one = begunWith(game.id);
    return one ? [{ ...one, game }] : [];
  });
  const hadWith = (side: Color) => {
    const some = begun.filter(({ game }) => game.beginning.player === side);
    return [...Map.groupBy(some, ({ opening }) => opening.family).values()]
      .map(together)
      .sort((a, b) => b.games.length - a.games.length);
  };
  return { white: hadWith('white'), black: hadWith('black') };
}

/**
 * Where the opening that a player has had with this side has a page of its own. Nothing in there may
 * look different once somebody has copied it.
 */
export const addressOf = (side: Color, { family }: Pick<OwnOpening, 'family'>): string =>
  `#profile/${side}/${encodeURIComponent(family).replaceAll("'", '%27')}`;

/** The opening on the page whose address goes on like this after its first slash. */
export function openingAt(
  part: string,
  own: Record<Color, OwnOpening[]>,
): { side: Color; opening: OwnOpening } | undefined {
  return COLORS.flatMap((side) => own[side].map((opening) => ({ side, opening }))).find(
    ({ side, opening }) => addressOf(side, opening) === `#profile/${part}`,
  );
}

/** What there is to say about games that have all begun with the same opening. */
function together(begun: (Begun & { game: Summary })[]): OwnOpening {
  const games = begun.map(({ game }) => game);
  const count = (end: EndForPlayer) => games.filter((game) => endForPlayer(game) === end).length;
  const known = begun.flatMap(({ chances }) => chances ?? []);
  const ways = [...Map.groupBy(begun, ({ opening }) => opening.since.position).values()];
  const { opening } = ways.sort((a, b) => b.length - a.length)[0]![0]!;
  return {
    family: opening.family,
    games,
    won: count('won'),
    drawn: count('drawn'),
    lost: count('lost'),
    abandoned: count('abandoned'),
    ...(known.length > 0 && {
      afterwards: {
        chances: known.reduce((sum, one) => sum + one, 0) / known.length,
        games: known.length,
      },
    }),
    since: opening.since,
  };
}
