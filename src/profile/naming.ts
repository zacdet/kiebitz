import type { Color } from 'chessops/types';
import { stepsOf } from '../game/opening';
import type { PastBlunders } from '../game/past-blunders';
import type { Summary } from '../game/summary';
import type { Opening, Openings } from '../openings/openings';
import { byTimer, type Rest } from '../progress/rests';
import { hasOpening, ownOpenings, type OwnOpening } from './own-openings';

/** What the profile says about the openings of a player. */
export interface Named extends Record<Color, OwnOpening[]> {
  /**
   * Why there are games missing here, if any: the app is still looking through them, or nobody can
   * read them at the moment.
   */
  missing: 'toCome' | 'unreadable' | undefined;
}

/** After the names of so many games, the page rests for so many milliseconds. */
const AT_ONCE = 50;
const REST = 50;

/**
 * Finds the names of what a player has opened with. For hundreds of games, that takes a moment and a
 * lot of memory if nobody ever rests. So it does that only once for the same moves.
 */
export class Naming {
  private readonly named = new Map<string, Opening | undefined>();

  constructor(
    private readonly past: Pick<PastBlunders, 'openings'>,
    private readonly rest: Rest = byTimer,
  ) {}

  /**
   * The openings in these games, as far as the app has looked through them. If some are missing, it
   * says that once more as soon as there is more to say.
   */
  async *of(games: readonly Summary[], names: Openings): AsyncGenerator<Named> {
    const counting = games.filter(hasOpening);
    let missing: Named['missing'] = 'toCome';
    for (let before = -1; missing === 'toCome';) {
      const { known, others } = await this.past.openings(counting);
      if (known.size === counting.length) missing = undefined;
      // Even if nobody is looking for more, a game may be missing that has ended meanwhile. If the
      // next answer does not know any more, there are games that nobody can read at the moment.
      else if (known.size === before) missing = 'unreadable';
      before = known.size;
      await this.name(
        [...known.values()].map(({ moves }) => moves),
        names,
      );
      const own = ownOpenings(counting, (game) => {
        const { moves, chances } = known.get(game) ?? {};
        const opening = moves === undefined ? undefined : this.named.get(moves);
        return opening && { opening, chances };
      });
      yield { ...own, missing };
      if (missing === 'toCome') await others;
    }
  }

  private async name(all: readonly string[], names: Openings): Promise<void> {
    const others = [...new Set(all)].filter((moves) => !this.named.has(moves));
    for (const [i, moves] of others.entries()) {
      if (i > 0 && i % AT_ONCE === 0) await this.rest(REST);
      this.named.set(moves, names.of(stepsOf(moves)));
    }
  }
}
