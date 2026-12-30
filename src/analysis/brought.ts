import type { Line } from '../board/line';

/**
 * What the review has shown when the player left it for the analysis board. While it plays through a
 * blunder, not all of these moves are from the game, and the address does not say anything about
 * them. So they last as long as moves that the player makes there: until they leave the board.
 */
let brought: { address: string; shown: Line } | undefined;

/** The player goes from the review to this address, with that on the board. */
export function bring(address: string, shown: Line): void {
  brought = { address, shown };
}

/** What they have brought to this address. After that, nobody has it any more. */
export function collect(address: string): Line | undefined {
  if (brought?.address !== address) return undefined;
  const { shown } = brought;
  brought = undefined;
  return shown;
}
