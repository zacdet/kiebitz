import type { Area } from '../progress/result';

/** A single position with a known solution. */
export interface Puzzle {
  id: string;
  /** The position before the first of the moves. */
  fen: string;
  /**
   * The solution, both sides in turn, like "e2e4". It ends with a move of the player. Puzzles from
   * Lichess begin with the opponent's move before it.
   */
  moves: string[];
  rating: number;
  /** How far off the rating may be: its standard deviation. */
  deviation: number;
  /** What it measures. */
  area: Area;
  /** Named after those of the source. A name means the same in every pack. */
  themes: string[];
  source: Source;
}

/** Where puzzles come from, and what one may do with them. */
export interface Source {
  name: string;
  url: string;
  /** As in https://spdx.org/licenses */
  license: string;
}

/** A file of puzzles from one source. Lists are written as one text, separated by blanks. */
export interface Pack {
  source: Source & {
    /** The checksum of the file the puzzles were chosen from. */
    sha256: string;
  };
  /** The area of all its puzzles. Without it, the themes of a puzzle tell its area. */
  area?: Area;
  puzzles: (Omit<Puzzle, 'moves' | 'area' | 'themes' | 'source'> & {
    moves: string;
    themes: string;
  })[];
}

export function readPack({ source, area, puzzles }: Pack): Puzzle[] {
  return puzzles.map((puzzle) => {
    const themes = puzzle.themes.split(' ');
    return {
      ...puzzle,
      moves: puzzle.moves.split(' '),
      area: area ?? areaByThemes(themes),
      themes,
      source,
    };
  });
}

/** The areas that puzzles from Lichess can measure. */
export const measuredAreas = ['tactics', 'calculation', 'endgame'] as const;

/** The one of these areas that a puzzle with these themes from Lichess belongs to. */
export function areaByThemes(themes: readonly string[]): (typeof measuredAreas)[number] {
  if (themes.includes('endgame')) return 'endgame';
  if (themes.includes('long') || themes.includes('veryLong')) return 'calculation';
  return 'tactics';
}
