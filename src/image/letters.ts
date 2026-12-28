/**
 * What stands on a board, as one letter for each square from a8 on: the one that FEN has for the
 * piece, and a dot where nothing stands.
 */

/** Takes a FEN, or only its first field. */
export const lettersOf = (fen: string): string[] => [
  ...fen
    .split(' ')[0]!
    .replaceAll('/', '')
    .replace(/\d/g, (count) => '.'.repeat(+count)),
];

/** The first field of a FEN. */
export const asFen = (letters: string[]): string =>
  letters
    .join('')
    .match(/.{8}/g)!
    .map((row) => row.replace(/\.+/g, ({ length }) => `${length}`))
    .join('/');
