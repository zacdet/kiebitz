export default {
  // Who is better. {side} is White or Black, {n} a number, and the score follows in brackets.
  white: 'White',
  black: 'Black',
  equal: 'Equal',
  slightlyBetter: '{side} is slightly better',
  better: '{side} is better',
  winning: '{side} is winning',
  mates: '{side} mates in {n} moves',
  matesNext: '{side} mates in one move',
  /** Stands between pawns and tenths of a pawn. */
  decimalPoint: '.',

  // What a program reads out instead of the signs in a move, like "Nxf7+"
  takes: 'takes',
  check: 'check',
  mate: 'mate',
  castlesShort: 'Castles short',
  castlesLong: 'Castles long',

  bestForWhite: 'Best moves for White',
  bestForBlack: 'Best moves for Black',
  moves: 'Moves',
  noMoves: 'Move for both sides. Your moves will be listed here.',
  startOver: 'Start over',

  // Instead of who is better
  tooFewPieces: 'Draw: too few pieces',
  noEngine: 'The chess engine does not start',
  notLoaded: 'The analysis board could not be loaded',
};
