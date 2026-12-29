import { pastBlunders } from '../game';
import type { Summary } from '../game/summary';
import type { Openings } from '../openings/openings';
import { Naming, type Named } from './naming';

/** All pages share it, so nobody looks for the same name twice. */
const naming = new Naming(pastBlunders);

/**
 * What the app knows about the openings in these games. That changes with them, and as long as the
 * app is still looking through some of them.
 */
export function follow(games: () => readonly Summary[] | undefined, openings: () => Openings) {
  let named = $state.raw<Named>();

  $effect(() => {
    const [latest, names] = [games(), openings()];
    if (!latest) return;
    let isLatest = true;
    void (async () => {
      for await (const one of naming.of(latest, names)) {
        if (!isLatest) return;
        named = one;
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
