import { measuredAreas, readPack, type Puzzle } from './puzzle';
import { Supply, type PackFile } from './supply';

/** Only the addresses are part of the program. So it starts without waiting for any puzzle. */
const addresses = import.meta.glob<string>(
  ['../../content/puzzles/*.json', '../../content/strategy/*.json'],
  { query: '?url', import: 'default', eager: true },
);

const files = Object.entries(addresses).map(([path, address]): PackFile => {
  // Those from Lichess have names like "tactics-0700.json".
  const [, name, from = 0] = /(\w+?)(?:-(\d+))?\.json$/.exec(path)!;
  const area = measuredAreas.find((area) => area === name) ?? 'strategy';
  return { area, from: Number(from), load: () => fetchPack(address) };
});

/**
 * All puzzles that come with the app. What was fetched from here stays only as long as somebody
 * holds on to it, so every round gets a supply of its own.
 */
export const openSupply = () => new Supply(files);

async function fetchPack(address: string): Promise<Puzzle[]> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return readPack(await response.json());
}
