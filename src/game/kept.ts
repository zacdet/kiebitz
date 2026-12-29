import type { Games } from '../progress/games';
import { beginningOf } from './entry';
import { Game } from './game';

/** The game with this id, if there is one that this version of the app can read. */
export async function keptGame(games: Games, id: string): Promise<Game | undefined> {
  const entries = await games.entriesOf(id);
  return beginningOf(entries) ? Game.of(entries) : undefined;
}
