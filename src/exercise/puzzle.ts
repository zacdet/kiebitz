/** A single position with a known solution. */
export interface Puzzle {
  id: string;
  /** The position before the opponent's move. */
  fen: string;
  /** The opponent's move, then the solution: the player and the opponent in turn, like "e2e4". */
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

/** The part of the game a puzzle belongs to. */
export function area({ themes }: Pick<Puzzle, 'themes'>): 'tactics' | 'calculation' | 'endgame' {
  if (themes.includes('endgame')) return 'endgame';
  if (themes.includes('long') || themes.includes('veryLong')) return 'calculation';
  return 'tactics';
}
