import address from '../../content/puzzles/lichess.json?url';
import { readPack, type Puzzle } from './puzzle';

/** Fetches the puzzles. They are not part of the program, so that it starts without them. */
export async function loadPuzzles(): Promise<Puzzle[]> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return readPack(await response.json());
}
