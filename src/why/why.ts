import type { Color } from 'chessops/types';
import type { Line } from '../board/line';
import type { Puzzle } from '../exercise/puzzle';
import { gain, type Gain } from './gain';
import { best, motifs, type Motif } from './motifs';
import type { NoReason, Reason } from './reason';
import { mainTheme, type Theme } from './themes';

/** What the app shows about the solution of a puzzle. */
export interface Why {
  /** What the solution brings. */
  gain?: Gain;
  /** Why it works, if the board proves it. */
  motif?: Motif;
  /** What the puzzle is about. It is shown if there is no motif. */
  theme?: Theme;
  /**
   * Why the player's move was wrong, or what the app says if that is not certain. Only there after
   * a wrong move, and never on strategy.
   */
  reason?: Reason | NoReason;
  /** Whether that is about a move from a game that the board has not shown. */
  inGame?: true;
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
