import { INITIAL_FEN } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { ENGINE_VERSION } from '../engine/engine';
import { lot } from '../session/lot';
import { Game } from './game';
import { OPPONENTS_VERSION } from './opponents';

/** What the player chooses before a game. */
export interface Choice {
  /** The number of the opponent, from 1 on. */
  opponent: number;
  colour: Color | 'random';
  /** The game stops after a blunder. */
  halts?: boolean;
}

/** A new game with this lot, for a player who is that strong at puzzles. */
export function beginGame(
  { opponent, colour, halts = false }: Choice,
  gameLot: string,
  rating: number,
): Game {
  const drawn = lot(`${gameLot} colour`) < 0.5 ? 'white' : 'black';
  return Game.begin({
    player: colour === 'random' ? drawn : colour,
    opponent: { number: opponent, version: OPPONENTS_VERSION },
    engine: ENGINE_VERSION,
    start: INITIAL_FEN,
    lot: gameLot,
    halts,
    strength: Math.round(rating),
  });
}
