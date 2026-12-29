import type { Board } from 'chessops/board';
import { SquareSet } from 'chessops/squareSet';
import { once, type Line } from '../board/line';

/**
 * After how many half-moves a phase has begun. Every game begins with the opening, and it may end
 * before there is another one. It may also go from the opening straight to the endgame.
 */
export interface Phases {
  middlegame?: number;
  endgame?: number;
}

export type Phase = 'opening' | keyof Phases;

/**
 * Where the middlegame and the endgame of a game begin. The pieces on the board decide that. This is
 * the rule of Lichess, and so are all of the numbers: the `Divider` of scalachess, which came under
 * the MIT licence, https://github.com/lichess-org/scalachess
 */
export const phasesOf = (game: Line): Phases => phasesUpTo(game.last());

const phasesUpTo = once((game): Phases => {
  const boards = game.steps().map(({ position }) => position.board);
  const begin = (isThere: (board: Board) => boolean) => {
    const ply = boards.findIndex(isThere);
    return ply < 0 ? undefined : ply;
  };
  const middlegame = begin((board) => count(board) <= 10 || isSparse(board) || mix(board) > 150);
  if (middlegame === undefined) return {};
  const endgame = begin((board) => count(board) <= 6);
  if (endgame === undefined) return { middlegame };
  return { ...(middlegame < endgame && { middlegame }), endgame };
});

/** To which phase a move belongs, by how many half-moves are on the board after it. */
export function phaseAt({ middlegame = Infinity, endgame = Infinity }: Phases, ply: number): Phase {
  if (ply >= endgame) return 'endgame';
  return ply >= middlegame ? 'middlegame' : 'opening';
}

/** All queens, rooks, bishops and knights. */
const count = ({ occupied, king, pawn }: Board): number => occupied.diff(king).diff(pawn).size();

/** Whether one side has hardly anything left on its first rank. The king counts as well. */
const isSparse = ({ white, black }: Board): boolean =>
  white.intersect(SquareSet.fromRank(0)).size() < 4 ||
  black.intersect(SquareSet.fromRank(7)).size() < 4;

/** How much both sides have come among each other: the sum over all squares of two by two. */
function mix({ white, black }: Board): number {
  let sum = 0;
  for (let rank = 1; rank < 8; rank++) {
    for (let file = 1; file < 8; file++) {
      const corner = 8 * (rank - 1) + file - 1;
      sum += mixAt(rank, countAt(corner, white), countAt(corner, black));
    }
  }
  return sum;
}

/**
 * How many pieces of one side are on four such squares. The app does this for every game that it
 * looks through, and with a list of the four, each game would leave another 0.6 MB behind.
 */
const countAt = (corner: number, side: SquareSet): number =>
  +side.has(corner) + +side.has(corner + 1) + +side.has(corner + 8) + +side.has(corner + 9);

/** What four such squares add to it, by who stands there. The lower two are on this rank. */
function mixAt(rank: number, whites: number, blacks: number): number {
  // Both sides count the same, each from its own end of the board.
  if (blacks > whites) return mixAt(8 - rank, blacks, whites);
  if (blacks === 2) return 7;
  if (blacks === 1) return whites === 1 ? 5 + Math.abs(4 - rank) : 1 + whites + rank;
  if (whites === 0) return 0;
  if (whites === 1) return 9 - rank;
  if (whites === 2) return rank > 2 ? rank : 0;
  return rank > 1 ? 2 + rank : 0;
}
