// A collection of positional puzzles, https://github.com/neilgd/chess-position-analysis-results
import type { Pack } from '../src/exercise/puzzle.ts';

/** The collection as it was on 7 May 2026, so that everyone who builds the pack gets the same. */
export const COLLECTION =
  'https://raw.githubusercontent.com/neilgd/chess-position-analysis-results/094563c759da3169ea3c4bdc9a2803116614e972/data/chess-positions.csv';

/**
 * The middle of each step. They go from 1200 to 1500, to 1800, to 2000 and above, which counts as
 * wide as the one before.
 */
const ratings: Record<string, number> = { 1: 1350, 2: 1650, 3: 1900, 4: 2100 };

/** How far apart the ratings of positions are that were graded more than once. */
const DEVIATION = 150;

/** The themes by their columns. Each name means only one thing, here and in the puzzles from Lichess. */
const themes = {
  initiative: 'initiative',
  development: 'development',
  endgame: 'endgameTechnique',
  space: 'space',
  trading: 'trading',
  prophylaxis: 'prophylaxis',
  coordination: 'coordination',
  exploitingweakness: 'exploitingWeakness',
  kingsafety: 'kingSafety',
  restriction: 'restriction',
  fixingstructure: 'fixingStructure',
  centrecontrol: 'centreControl',
  other: 'other',
};

/** Reads the collection. Of a position that comes several times, only the first stays. */
export function strategyPuzzles(csv: string): Pack['puzzles'] {
  // No field contains a comma, so there are no quotes to deal with.
  const [columns, ...rows] = csv
    .trimEnd()
    .split('\n')
    .map((line) => line.split(','));
  const seen = new Set<string>();
  return rows
    .map((fields) => {
      const field = (name: string) => {
        const value = fields[columns!.indexOf(name)];
        if (!value || fields.length !== columns!.length) {
          throw new Error(`No ${name} in: ${fields.join(',')}`);
        }
        return value;
      };
      const rating = ratings[field('difficulty')];
      const named = Object.entries(themes).filter(([column]) => field(column) === '1');
      if (!rating || named.length === 0) throw new Error(`Not a puzzle: ${fields.join(',')}`);
      return {
        id: `strategy-${field('internal_id')}`,
        fen: field('fen'),
        moves: field('best_move'),
        rating,
        deviation: DEVIATION,
        themes: named.map(([, name]) => name).join(' '),
      };
    })
    .filter(({ fen }) => {
      // The counters at the end make no difference to the player.
      const position = fen.split(' ').slice(0, 4).join(' ');
      return !seen.has(position) && seen.add(position);
    });
}
