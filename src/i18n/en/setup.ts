/** What setting up a position says. {side} is White or Black. */
export default {
  setUp: 'Set up position',
  /** The button that leads there */
  open: 'Set up position …',
  /** Where the way back from the last question leads, after “Back to” */
  pieces: 'the pieces',
  howTo: 'Choose a piece and then a square, or drag it.',
  /** Whose turn it is. There are two to choose from. */
  toMove: 'To move',
  remove: 'Delete',
  start: 'Starting position',
  clear: 'Clear board',
  done: 'Done',

  // Why a position cannot come up in a game
  pawnOnEdge: 'No pawn ever stands on the first or last rank',
  severalKings: '{side} has more than one king',
  tooMany: '{side} has more pieces than there can be',
  kingsTouch: 'Two kings never stand next to each other',
  inCheck: '{side} is in check, but not to move',
  noKing: '{side} has no king',
  noTurn: 'Whose move is it?',

  // The last question. Before it stands who is to move.
  whatIsTrue: 'Which of these is true?',
  castlesShort: '{side} can still castle short',
  castlesLong: '{side} can still castle long',
};
