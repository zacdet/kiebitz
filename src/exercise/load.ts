import lichess from '../../content/puzzles/lichess.json?url';
import strategy from '../../content/strategy/strategy.json?url';
import { readPack, type Puzzle } from './puzzle';

/** Fetches the puzzles that measure tactics, calculation and endgame. */
export const loadPuzzles = () => fetchPack(lichess);

/** Fetches the puzzles on strategy. */
export const loadStrategy = () => fetchPack(strategy);

/** Puzzles are not part of the program, so that it starts without them. */
async function fetchPack(address: string): Promise<Puzzle[]> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return readPack(await response.json());
}
