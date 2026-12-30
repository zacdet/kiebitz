import { progress } from '../progress';
import type { Game } from './game';

/** The game with this id, for a page about it. What it takes to read one only comes with that page. */
export async function loadGame(id: string): Promise<Game | undefined> {
  const { keptGame } = await import('./kept');
  const game = await keptGame(progress.games, id);
  if (!game && progress.games.notRead) throw new Error('Nobody knows whether there is such a game');
  return game;
}
