import { Chess, normalizeMove } from 'chessops/chess';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import { longestOf } from '../blunder/examine';
import { chance, forSide } from '../engine/chance';
import { writeMove } from '../engine/uci';
import { phasesOf } from '../review/phases';
import { knownIn } from './evaluation';
import type { Game } from './game';

/**
 * What a game says about its opening. The name is not among it: the start page already has the app
 * look through the games, and nobody should have to load the names of all openings there.
 */
export interface FoundOpening {
  /** The first moves, like "e2e4 e7e5", as long as there may be a name for the position. */
  moves: string;
  /**
   * The winning chances of the player when the opening was over, from 0 to 100. Nothing, if the game
   * was over before, or if the engine has not looked at that position.
   */
  chances?: number;
}

/**
 * No position with a name has fewer pieces than this. Pieces never come back, so whatever comes
 * later in the game has none either.
 */
const FEWEST_PIECES = 22;

export function openingIn({
  beginning,
  entries,
  line,
}: Pick<Game, 'beginning' | 'entries' | 'line'>): FoundOpening {
  const moves = line
    .steps()
    .filter(({ ply, position }) => ply > 0 && position.board.occupied.size() >= FEWEST_PIECES)
    .map((step) => writeMove(step.back().position, step.lastMove!))
    .join(' ');
  // A game that begins as usual never gets to the endgame without one.
  const { middlegame } = phasesOf(line);
  if (middlegame === undefined) return { moves };
  const after = line.at(middlegame);
  const found = longestOf(knownIn(entries))(after);
  if (!found) return { moves };
  const white = forSide(after.position.turn, chance(found.score));
  return { moves, chances: forSide(beginning.player, white) };
}

/**
 * Goes through these moves once more. It is the same position all the time, and it changes. The app
 * has written them down itself, so nobody asks for the rules again. For hundreds of games, that would
 * take more memory than all the rest.
 */
export function* stepsOf(
  moves: string,
): Generator<{ position: Chess; lastMove?: NormalMove | undefined }> {
  const position = Chess.default();
  yield { position };
  for (const uci of moves.split(' ')) {
    const move = parseUci(uci);
    if (!move) return;
    const lastMove = normalizeMove(position, move) as NormalMove;
    position.play(lastMove);
    yield { position, lastMove };
  }
}
