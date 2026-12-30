import type { Line } from '../board/line';

/**
 * What the review has shown when the player left it for the analysis board. While it plays through a
 * blunder, not all of these moves are from the game, and the address does not say anything about
 * them. So they are gone after a reload.
 */
let brought: { address: string; shown: Line } | undefined;

/** The player goes from the review to this address, with that on the board. */
export function bring(address: string, shown: Line): void {
  brought = { address, shown };
}

/** What they have brought to this address, unless they have come some other way. */
export const broughtTo = (address: string): Line | undefined =>
  brought?.address === address ? brought.shown : undefined;
