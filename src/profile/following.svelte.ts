import { pastBlunders } from '../game';
import type { Summary } from '../game/summary';
import type { Openings } from '../openings/openings';
import { Naming, type Named } from './naming';

/** All pages share it, so nobody looks for the same name twice. */
const naming = new Naming(pastBlunders);

/** The games of a player as far as somebody can read them, the latest one first. */
export interface Listed {
  games: readonly Summary[];
  isAll: boolean;
}

/**
 * What the app knows about the openings in these games. That changes with them, and as long as the
 * app is still looking through some of them. If they are not all, the others count as unreadable.
 */
export function follow(list: () => Listed | undefined, openings: () => Openings) {
  let named = $state.raw<Named>();

  $effect(() => {
    const [latest, names] = [list(), openings()];
    if (!latest) return;
    const { games, isAll } = latest;
    let isLatest = true;
    void (async () => {
      for await (const one of naming.of(games, names)) {
        if (!isLatest) return;
        named = isAll ? one : { ...one, missing: one.missing ?? 'unreadable' };
      }
    })();
    return () => (isLatest = false);
  });

  return {
    get named() {
      return named;
    },
  };
}
