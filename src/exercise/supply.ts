import type { Area } from '../progress/result';
import type { Puzzle } from './puzzle';

/** A pack that can be fetched. */
export interface PackFile {
  /** The area of all its puzzles. */
  area: Area;
  /** Where its ratings begin. They end where those of the next pack of this area begin. */
  from: number;
  load: () => Promise<Puzzle[]>;
}

/** What a puzzle should be like. */
export interface Wish {
  /**
   * The areas it may come from. The number makes its puzzles seem further away than they are, in
   * points of rating. So one area can come first, and others only help out.
   */
  areas: Partial<Record<Area, number>>;
  /** The rating it should have. */
  rating: number;
  /** Everything else it has to be. */
  fits: (puzzle: Puzzle) => boolean;
  /** Decides between puzzles that are about equally hard: a number from 0 up to 1. */
  draw: (puzzle: Puzzle) => number;
}

/** Puzzles whose ratings are this far apart are about equally hard. */
const ALIKE = 50;

/**
 * All puzzles that come with the app, in many packs. A pack is only fetched when there may be a
 * puzzle in it that somebody is looking for, and then it stays here.
 */
export class Supply {
  private readonly packs: (PackFile & { to: number })[];
  private readonly fetched = new Map<PackFile, Promise<Puzzle[]>>();

  constructor(files: readonly PackFile[]) {
    this.packs = files.map((file) => {
      const later = files.filter(({ area, from }) => area === file.area && from > file.from);
      return { ...file, to: Math.min(...later.map(({ from }) => from)) };
    });
  }

  /**
   * The puzzle that comes closest to a wish, or nothing if none fits. It looks through the packs
   * from the closest to the furthest, until none of the others can have a closer one. So it always
   * finds the same puzzle, whatever was fetched before.
   */
  async closest({ areas, rating, fits, draw }: Wish): Promise<Puzzle | undefined> {
    let [best, least]: [Puzzle | undefined, number] = [undefined, Infinity];
    for (const [distance, packs] of this.fromNearToFar(areas, rating)) {
      if (distance >= least) break;
      for (const puzzle of await this.fetch(packs)) {
        const away = areas[puzzle.area]! + Math.abs(puzzle.rating - rating);
        if (away >= least || !fits(puzzle)) continue;
        const total = away + ALIKE * draw(puzzle);
        if (total < least) [best, least] = [puzzle, total];
      }
    }
    return best;
  }

  /** The puzzle with this id, if it is still there. By now it may be rated differently. */
  async find({ id, area, rating }: Pick<Puzzle, 'id' | 'area' | 'rating'>) {
    for (const [, packs] of this.fromNearToFar({ [area]: 0 }, rating)) {
      const found = (await this.fetch(packs)).find((puzzle) => puzzle.id === id);
      if (found) return found;
    }
    return undefined;
  }

  /** The packs of these areas by their distance from a rating. Several can be equally close. */
  private fromNearToFar(areas: Wish['areas'], rating: number) {
    const distance = ({ area, from, to }: (typeof this.packs)[number]) =>
      areas[area]! + Math.max(0, from - rating, rating - to);
    const packs = this.packs.filter(({ area }) => areas[area] !== undefined);
    return [...Map.groupBy(packs, distance)].sort(([a], [b]) => a - b);
  }

  /** Fetches packs at the same time, unless they are here already. */
  private async fetch(packs: readonly PackFile[]): Promise<Puzzle[]> {
    const puzzles = packs.map((pack) => {
      const known = this.fetched.get(pack);
      if (known) return known;
      const loading = pack.load();
      this.fetched.set(pack, loading);
      // Whoever asks again gets another try.
      loading.catch(() => this.fetched.delete(pack));
      return loading;
    });
    return (await Promise.all(puzzles)).flat();
  }
}
