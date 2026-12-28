import type { Games } from '../progress/games';
import { Game } from './game';

/** The game with this id, if there is one that this version of the app can read. */
export async function keptGame(games: Games, id: string): Promise<Game | undefined> {
  const entries = await games.entriesOf(id);
  return entries[0]?.kind === 'beginning' ? Game.of(entries) : undefined;
}
