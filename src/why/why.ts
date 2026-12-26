import type { Color } from 'chessops/types';
import type { Line } from '../board/line';
import { gain, type Gain } from './gain';
import { kinds, motifs, type Motif } from './motifs';
import { isStrategy, mainTheme, type Theme } from './themes';

/** What the app shows about the solution of a puzzle. */
export interface Why {
  /** What the solution brings. */
  gain?: Gain;
  /** Why it works, if the board proves it. */
  motif?: Motif;
  /** What the puzzle is about, for those that cannot be proven. */
  theme?: Theme;
}

/** Explains the rest of a line to a side. Strategy puzzles have nothing to count or to prove. */
export function why(solution: Line, side: Color, themes: string[]): Why {
  const theme = mainTheme(themes);
  if (isStrategy(themes)) return { theme };
  return { gain: gain(solution, side), motif: best(motifs(solution, side)), theme };
}

/** Of several motifs, the one that wins most. If that is not clear, the one that explains more. */
function best(found: Motif[]): Motif | undefined {
  const rank = ({ kind }: Motif) => kinds.indexOf(kind);
  return found.toSorted((a, b) => b.wins - a.wins || rank(a) - rank(b))[0];
}
