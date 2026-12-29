import type { Color } from 'chessops/types';
import { forSide } from '../../src/engine/chance';
import type { Pressure } from './fading';

/** What a draft makes of a game, and the winning chances of White in every position of it. */
export interface Judged {
  pressure: Pressure;
  chances: readonly (number | undefined)[];
}

/** Below that a side is losing, and the other one winning. */
export const LOSING = 25;

/**
 * Whose pressure a draft shows: how often a side is beyond the band while it is losing, winning or
 * neither. Nobody thought of this before the pictures were there. So it says why the drafts are as
 * they are, but not whether they are of any use.
 */
export function whosePressure(
  games: readonly Judged[],
  band: number,
): Record<'losing' | 'open' | 'winning', number> {
  const all = games.flatMap(({ pressure, chances }) =>
    (['white', 'black'] satisfies Color[]).flatMap((side) =>
      chances.flatMap((chance, ply) =>
        ply && chance !== undefined
          ? { own: forSide(side, chance), isBeyond: pressure[side][ply]! > band }
          : [],
      ),
    ),
  );
  const share = (isMeant: (own: number) => boolean) => {
    const meant = all.filter(({ own }) => isMeant(own));
    return meant.filter(({ isBeyond }) => isBeyond).length / meant.length;
  };
  return {
    losing: share((own) => own < LOSING),
    open: share((own) => own >= LOSING && own <= 100 - LOSING),
    winning: share((own) => own > 100 - LOSING),
  };
}
