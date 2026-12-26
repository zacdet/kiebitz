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
  /** How far off the rating may be: its standard deviation, as Glicko-2 calculates it. */
  deviation: number;
  /** As the source names them. */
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
  puzzles: (Omit<Puzzle, 'moves' | 'themes' | 'source'> & { moves: string; themes: string })[];
}

export function readPack({ source, puzzles }: Pack): Puzzle[] {
  return puzzles.map((puzzle) => ({
    ...puzzle,
    moves: puzzle.moves.split(' '),
    themes: puzzle.themes.split(' '),
    source,
  }));
}

/** The areas that puzzles from Lichess can measure. */
export const measuredAreas = ['tactics', 'calculation', 'endgame'] as const;

/** The one of these areas that a puzzle belongs to. */
export function area({ themes }: Pick<Puzzle, 'themes'>): (typeof measuredAreas)[number] {
  if (themes.includes('endgame')) return 'endgame';
  if (themes.includes('long') || themes.includes('veryLong')) return 'calculation';
  return 'tactics';
}
