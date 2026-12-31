/** What setting up a position says. {side} is White or Black. */
export default {
  setUp: 'Stellung aufbauen',
  /** The button that leads there */
  open: 'Stellung aufbauen …',
  /** Where the way back from the last question leads, after “Zurück zu” */
  pieces: 'den Figuren',
  howTo: 'Wähl eine Figur und dann ein Feld, oder zieh sie.',
  /** Whose turn it is. There are two to choose from. */
  toMove: 'Am Zug',
  remove: 'Löschen',
  start: 'Grundstellung',
  clear: 'Brett leeren',
  done: 'Fertig',

  // Why a position cannot come up in a game
  pawnOnEdge: 'Auf der ersten und letzten Reihe steht nie ein Bauer',
  severalKings: '{side} hat mehr als einen König',
  tooMany: '{side} hat mehr Figuren, als es geben kann',
  kingsTouch: 'Zwei Könige stehen nie nebeneinander',
  inCheck: '{side} steht im Schach, ist aber nicht am Zug',
  noKing: '{side} hat keinen König',
  noTurn: 'Wer ist am Zug?',

  // The last question. Before it stands who is to move.
  whatIsTrue: 'Was davon stimmt?',
  castlesShort: '{side} kann noch kurz rochieren',
  castlesLong: '{side} kann noch lang rochieren',
};
