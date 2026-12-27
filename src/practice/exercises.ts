import type { Puzzle } from '../exercise/puzzle';
import type { Area, NewResult } from '../progress/result';

/** One of the 23 themes a player can practise on purpose. */
export interface Exercise {
  /** Results and addresses contain it, so it never changes. */
  key: string;
  area: Area;
  /**
   * A puzzle with any of these themes belongs to it, whatever else it belongs to. Without themes,
   * there is no hint: every puzzle that measures belongs to it, and they are harder than usual.
   */
  themes?: readonly string[];
}

const list = [
  { key: 'punish', area: 'tactics', themes: ['hangingPiece', 'trappedPiece'] },
  { key: 'doubleAttack', area: 'tactics', themes: ['fork', 'discoveredAttack', 'doubleCheck'] },
  { key: 'pinAndSkewer', area: 'tactics', themes: ['pin', 'skewer'] },
  {
    key: 'removeDefender',
    area: 'tactics',
    themes: ['capturingDefender', 'deflection', 'interference'],
  },
  { key: 'sacrifice', area: 'tactics', themes: ['sacrifice', 'attraction', 'clearance'] },
  {
    key: 'matePatterns',
    area: 'tactics',
    themes: [
      'anastasiaMate',
      'arabianMate',
      'backRankMate',
      'balestraMate',
      'blindSwineMate',
      'bodenMate',
      'cornerMate',
      'doubleBishopMate',
      'dovetailMate',
      'epauletteMate',
      'hookMate',
      'killBoxMate',
      'morphysMate',
      'operaMate',
      'pillsburysMate',
      'smotheredMate',
      'swallowstailMate',
      'triangleMate',
      'vukovicMate',
    ],
  },
  { key: 'kingAttack', area: 'tactics', themes: ['kingsideAttack', 'exposedKing'] },
  { key: 'defence', area: 'tactics', themes: ['defensiveMove', 'equality'] },

  { key: 'longLines', area: 'calculation', themes: ['long', 'veryLong'] },
  { key: 'quietMoves', area: 'calculation', themes: ['intermezzo', 'quietMove'] },
  { key: 'noHint', area: 'calculation' },

  { key: 'space', area: 'strategy', themes: ['space', 'centreControl'] },
  { key: 'development', area: 'strategy', themes: ['development', 'initiative'] },
  { key: 'coordination', area: 'strategy', themes: ['coordination'] },
  { key: 'restriction', area: 'strategy', themes: ['restriction', 'prophylaxis'] },
  { key: 'trading', area: 'strategy', themes: ['trading', 'fixingStructure'] },
  { key: 'kingSafety', area: 'strategy', themes: ['kingSafety'] },

  { key: 'pawnEndgames', area: 'endgame', themes: ['pawnEndgame'] },
  { key: 'rookEndgames', area: 'endgame', themes: ['rookEndgame'] },
  { key: 'minorPieceEndgames', area: 'endgame', themes: ['bishopEndgame', 'knightEndgame'] },
  { key: 'queenEndgames', area: 'endgame', themes: ['queenEndgame'] },
  { key: 'zugzwang', area: 'endgame', themes: ['zugzwang'] },

  { key: 'openingTactics', area: 'opening', themes: ['openingTags'] },
] as const satisfies readonly Exercise[];

export type ExerciseKey = (typeof list)[number]['key'];

/** In the order in which the app lists them. */
export const exercises: readonly (Exercise & { key: ExerciseKey })[] = list;

/** Whether there are exercises in an area that goes by this name. */
export const hasExercises = (name: string): boolean => exercises.some(({ area }) => area === name);

/** Whether a puzzle can be given in an exercise. It may belong to several of them, or to none. */
export function belongsTo({ themes }: Exercise, puzzle: Pick<Puzzle, 'area' | 'themes'>): boolean {
  if (!themes) return puzzle.area !== 'strategy';
  return puzzle.themes.some((theme) => themes.includes(theme));
}

/** Whether a puzzle was given for the exercise with this key. */
export const isFor =
  (key: string) =>
  (result: NewResult): boolean =>
    result.kind === 'exercise' && result.exercise === key;
