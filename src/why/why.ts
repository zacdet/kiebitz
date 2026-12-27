import type { Color } from 'chessops/types';
import type { Line } from '../board/line';
import type { Puzzle } from '../exercise/puzzle';
import { gain, type Gain } from './gain';
import { kinds, motifs, type Motif } from './motifs';
import type { Reason } from './reason';
import { mainTheme, type Theme } from './themes';

/** What the app shows about the solution of a puzzle. */
export interface Why {
  /** What the solution brings. */
  gain?: Gain;
  /** Why it works, if the board proves it. */
  motif?: Motif;
  /** What the puzzle is about. It is shown if there is no motif. */
  theme?: Theme;
  /** Why the player's move was wrong. Only there after a wrong move in tactics or in an endgame. */
  reason?: Reason | 'unsure';
}

/**
 * Explains the solution of a puzzle to a side: what all of it brings, and why it works from the
 * position on the board on. Strategy puzzles have nothing to count or to prove. Of several themes,
 * it names one that the player practises, if there is any.
 */
export function why(
  solution: Line,
  side: Color,
  { area, themes }: Pick<Puzzle, 'area' | 'themes'>,
  practised?: readonly string[],
): Why {
  const theme = mainTheme(themes, practised);
  if (area === 'strategy') return { theme };
  return {
    gain: gainOf(solution.first(), side, themes),
    motif: best(motifs(solution, side)),
    theme,
  };
}

/** Without mate and material, only the database can tell a clear advantage from an equal position. */
function gainOf(solution: Line, side: Color, themes: string[]): Gain {
  const counted = gain(solution, side);
  return counted === 'advantage' && themes.includes('equality') ? 'equality' : counted;
}

/**
 * Of several motifs, the one that wins most: mate, and then what is worth more. If it is the same,
 * the one that pays off first, as with a piece that the first move takes, and after that the one
 * that explains more.
 */
export function best(found: Motif[]): Motif | undefined {
  const paid = ({ paysOff = Infinity }: Motif) => paysOff;
  const rank = ({ kind }: Motif) => kinds.indexOf(kind);
  return found.toSorted((a, b) => b.value - a.value || paid(a) - paid(b) || rank(a) - rank(b))[0];
}
