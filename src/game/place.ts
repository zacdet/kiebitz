/** A place in a game that is kept: the position after so many half-moves. */
export interface Place {
  /** The id of the game. */
  id: string;
  ply: number;
}

/**
 * From where the player has come to look at this game: the last page with a link to it. From any
 * other one, they have only come back. "#play" has links to the latest games and to the one that has
 * just ended there, but whoever has gone there from this very game has come back as well. If the app
 * does not know it, it is where all games are.
 */
export const originOf = (visited: readonly string[], id: string): string =>
  visited.findLast(
    (address, i) =>
      /^#(games$|read-in$|profile\/)/.test(address) ||
      (address === '#play' && !`${visited[i - 1]}/`.startsWith(`#games/${id}/`)),
  ) ?? '#games';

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
