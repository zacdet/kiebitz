/** What strategy puzzles are about. */
const strategyThemes = [
  'gainingSpace',
  'controllingTheCentre',
  'pieceDevelopment',
  'initiative',
  'pieceCoordination',
  'restrictingOpponentsPieces',
  'prophylaxis',
  'trading',
  'fixingThePawnStructure',
  'kingSafety',
  'exploitingAWeakness',
  'endgameTechnique',
  'other',
] as const;

/**
 * What puzzles from Lichess are about, from the themes that say most about the idea to those that
 * say least. Every puzzle has one of the last three. Mates are missing, because every mate can be
 * proven, and so is what says little about the idea, such as how long the solution is, or that a
 * piece stays on its line (`collinearMove`).
 */
const lichessThemes = [
  'capturingDefender',
  'deflection',
  'attraction',
  'interference',
  'trappedPiece',
  'xRayAttack',
  'intermezzo',
  'clearance',
  'doubleCheck',
  'discoveredCheck',
  'discoveredAttack',
  'skewer',
  'pin',
  'fork',
  'zugzwang',
  'hangingPiece',
  'underPromotion',
  'promotion',
  'enPassant',
  'advancedPawn',
  'sacrifice',
  'quietMove',
  'defensiveMove',
  'castling',
  'exposedKing',
  'attackingF2F7',
  'kingsideAttack',
  'queensideAttack',
  'pawnEndgame',
  'knightEndgame',
  'bishopEndgame',
  'rookEndgame',
  'queenEndgame',
  'queenRookEndgame',
  'endgame',
  'middlegame',
  'opening',
] as const;

export type Theme = (typeof strategyThemes)[number] | (typeof lichessThemes)[number];

/** The theme that says most about a puzzle. */
export function mainTheme(themes: string[]): Theme | undefined {
  return [...strategyThemes, ...lichessThemes].find((theme) => themes.includes(theme));
}

export function isStrategy(themes: string[]): boolean {
  return strategyThemes.some((theme) => themes.includes(theme));
}
