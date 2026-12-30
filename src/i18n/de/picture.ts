/** What reading a position from a picture says. */
export default {
  open: 'Screenshot öffnen …',
  fromPicture: 'Stellung aus einem Screenshot',
  /** What a screen reader says for it. */
  yours: 'Dein Bild',

  searching: 'Das Brett wird gesucht …',
  noPicture: 'Diese Datei lässt sich nicht als Bild öffnen',
  notLoaded: 'Die Bilderkennung lässt sich nicht laden',
  noBoard: 'Kein Brett gefunden. Zieh auf dem Bild einen Rahmen darum.',
  severalBoards: 'Mehrere Bretter gefunden. Tipp auf das richtige.',
  /** One of several. {n} is a number. */
  board: 'Brett {n}',

  // About one square after the other. The pieces and their endings are as in `why.ts`.
  whitePiece: 'Steht im Kreis ein{1:|e} weiße{1:r|} {1}? Sonst ändere es.',
  blackPiece: 'Steht im Kreis ein{1:|e} schwarze{1:r|} {1}? Sonst ändere es.',
  nothing: 'Ist das Feld im Kreis leer? Sonst ändere es.',
  right: 'Stimmt',
  compare: 'Vergleich Brett und Bild, und ändere, was nicht stimmt.',
  /** When so much of it is strange that every square may be wrong */
  unusual: 'Vieles ist hier unsicher. Ist jedes Feld wie auf dem Bild?',

  // Who sits at the bottom, where the picture does not say enough
  whiteBelow: 'Sitzt unten Weiß? Sonst dreh die Stellung um.',
  blackBelow: 'Sitzt unten Schwarz? Sonst dreh die Stellung um.',
  turnAround: 'Umdrehen',
};
