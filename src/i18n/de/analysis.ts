export default {
  // Who is better. {side} is White or Black, and {n} a number. Without a mate, the score follows in
  // brackets.
  white: 'Weiß',
  black: 'Schwarz',
  equal: 'Ausgeglichen',
  slightlyBetter: '{side} steht etwas besser',
  better: '{side} steht besser',
  winning: '{side} steht auf Gewinn',
  mates: '{side} setzt in {n} Zügen matt',
  matesNext: '{side} setzt in einem Zug matt',
  /** Stands between pawns and tenths of a pawn. */
  decimalPoint: ',',

  // What a screen reader says instead of the signs in a move, like "Nxf7+"
  takes: 'schlägt',
  check: 'Schach',
  mate: 'matt',
  castlesShort: 'Kurze Rochade',
  castlesLong: 'Lange Rochade',

  bestForWhite: 'Beste Züge für Weiß',
  bestForBlack: 'Beste Züge für Schwarz',
  moves: 'Züge',
  noMoves: 'Zieh für beide Seiten. Deine Züge stehen dann hier.',
  // One that somebody has tried out instead of the one of the game
  ownMove: 'eigener Zug',
  /** What leads to another one: setting it up, a screenshot, or the start of a game */
  otherPosition: 'Andere Stellung',
  backToGame: 'Zurück zur Partie',
  startOver: 'Neu anfangen',

  // Instead of who is better
  tooFewPieces: 'Remis: zu wenig Figuren',
  noEngine: 'Die Schach-Engine startet nicht',
  notLoaded: 'Das Analysebrett lässt sich nicht laden',
};
