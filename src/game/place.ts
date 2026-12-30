/** A place in a game that is kept: the position after so many half-moves. */
export interface Place {
  /** The id of the game. */
  id: string;
  ply: number;
}

/**
 * From where the player has come to look at a game: the last of these pages, but the review of a game
 * and the analysis board do not count, because they go back and forth between those. If the app does
 * not know it, it is where all games are.
 */
export const originOf = (visited: readonly string[]): string =>
  visited.findLast((address) => !/^(#games\/|#analysis|$)/.test(address)) ?? '#games';

/** Where the review of the game begins at this place. */
export const reviewOf = ({ id, ply }: Place): string => `#games/${id}/${ply}`;

/** Where the analysis board begins with the whole game, at this place. */
export const analysisOf = ({ id, ply }: Place): string => `#analysis/game/${id}/${ply}`;

/** The place that comes after "#games/". Without a number, it is the beginning of the game. */
export function placeIn(part: string): Place {
  const [id = '', ply = ''] = part.split('/');
  return { id, ply: /^\d+$/.test(ply) ? Number(ply) : 0 };
}

/** The place that comes after "#analysis/", unless that is a position. No position begins like this. */
export const gameIn = (part = ''): Place | undefined =>
  part.startsWith('game/') ? placeIn(part.slice('game/'.length)) : undefined;
