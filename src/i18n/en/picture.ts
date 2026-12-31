/** What reading a position from a picture says. */
export default {
  open: 'Open a screenshot …',
  fromPicture: 'Position from a screenshot',
  /** What a screen reader says for it. */
  yours: 'Your picture',

  searching: 'Looking for the board …',
  noPicture: 'This file cannot be opened as a picture',
  notLoaded: 'What it takes to read pictures could not be loaded',
  noBoard: 'No board found. Draw a frame around it on the picture.',
  severalBoards: 'Several boards found. Tap the right one.',
  /** One of several. {n} is a number. */
  board: 'Board {n}',

  // About one square after the other. The pieces and their endings are as in `why.ts`.
  whitePiece: 'Is there a white {1} in the circle? If not, change it.',
  blackPiece: 'Is there a black {1} in the circle? If not, change it.',
  nothing: 'Is the square in the circle empty? If not, change it.',
  right: 'Yes',
  compare: 'Compare board and picture, and change what is wrong.',
  /** When so much of it is strange that every square may be wrong */
  unusual: 'Much is uncertain here. Is every square as on the picture?',

  // Who sits at the bottom, where the picture does not say enough
  whiteBelow: 'Is White at the bottom? If not, turn it around.',
  blackBelow: 'Is Black at the bottom? If not, turn it around.',
  turnAround: 'Turn around',
};
