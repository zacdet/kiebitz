import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import de from '../i18n/de/why';
import en from '../i18n/en/why';
import { play } from './play.test-support';
import { sentence } from './sentence';
import { why } from './why';

// Puzzles from Lichess, a few only from a later move on. The sentences were written by hand while
// looking at the board.

test.each<{ name: string; fen: string; moves: string; side: Color; de: string; en: string }>([
  {
    name: '84dS5, mate',
    fen: '4kb1r/1Q4pp/pB3p2/q3n3/1p6/2P4P/PP3P1P/2KR4 b k - 0 17',
    moves: 'a5a2 d1d8',
    side: 'white',
    de: 'Dein Turm gibt Schach, und nichts hilft dagegen.',
    en: 'Your rook gives check, and there is no defence.',
  },
  {
    name: 'APOq7, mate by two pieces at once',
    fen: '2k4r/1pp1b3/p1n5/5Rp1/4p1B1/2P1B1P1/PKP3r1/4R3 b - - 3 27',
    moves: 'g2g3 f5f8',
    side: 'white',
    de: 'Dein Turm und dein Läufer geben Schach, und nichts hilft dagegen.',
    en: 'Your rook and your bishop give check, and there is no defence.',
  },
  {
    name: 'LiQ8j, a pawn that gets through',
    fen: '8/1r6/6PK/8/pk6/8/8/R7 b - - 4 54',
    moves: 'b7b6 a1b1 b4a5 b1b6 a5b6 g6g7',
    side: 'white',
    de: 'Freibauer: Nichts hält deinen Bauern mehr auf.',
    en: 'Passed pawn: Nothing stops your pawn any more.',
  },
  {
    name: 'W5U35, a piece steps out of the way of another one',
    fen: 'r2qk2r/ppp1ppb1/3p2pp/3Pn2P/2PnP3/5P2/PP2BP2/RNBQK2R w KQkq - 0 12',
    moves: 'd1d4 e5f3 e2f3 g7d4',
    side: 'black',
    de: 'Abzug: Dein Springer gibt deinem Läufer den Weg zur gegnerischen Dame frei.',
    en: 'Discovered attack: Your knight clears your bishop’s way to the enemy queen.',
  },
  {
    name: 'HzsBt, the pawn that clears the way becomes a queen',
    fen: '8/3k4/3P4/1p2P3/3B4/2P3p1/5p2/5Kb1 w - - 4 45',
    moves: 'd4e3 g3g2 f1g2 f2f1q g2f1 g1e3',
    side: 'black',
    de: 'Abzug: Dein Bauer gibt deinem Läufer den Weg zum gegnerischen Läufer frei.',
    en: 'Discovered attack: Your pawn clears your bishop’s way to the enemy bishop.',
  },
  {
    name: 'rN8MA, a check keeps both rooks from taking back',
    fen: '8/5R2/1kp5/p6r/P1R2p2/1P1Nb1r1/2P1K3/8 w - - 1 42',
    moves: 'd3f4 h5h2 e2d3 e3f4',
    side: 'black',
    de: 'Abzugsschach: Dein Turm gibt Schach, niemand kann zurückschlagen.',
    en: 'Discovered check: Your rook gives check, so nobody can take back.',
  },
  {
    name: 'BZxx6, a check gives a pawn the time to take a bishop',
    fen: '8/pB6/1p6/3P1Kb1/P7/2P5/3r2k1/8 b - - 1 57',
    moves: 'g5e7 d5d6 g2f2 d6e7',
    side: 'white',
    de: 'Abzugsschach: Dein Läufer gibt Schach, deshalb fällt der gegnerische Läufer.',
    en: 'Discovered check: Your bishop gives check, so the enemy bishop falls.',
  },
  {
    name: 'WHz8z, the king has to move',
    fen: '8/8/5P2/1p6/1P6/2P1k3/r7/4KR2 w - - 3 43',
    moves: 'e1d1 a2a1 d1c2 a1f1',
    side: 'black',
    de: 'Spieß: Der gegnerische König muss weichen, dahinter fällt der Turm.',
    en: 'Skewer: The enemy king must move, and the rook behind it falls.',
  },
  {
    name: 'LafQP, the queen has to move',
    fen: '2qr2k1/p3b1p1/1p2b2p/2p1Qp2/2P2P2/1P2B3/P1B3PP/5RK1 w - - 2 24',
    moves: 'c2f5 e6f5 e5e7 d8e8 e7d6 e8e3',
    side: 'black',
    de: 'Spieß: Die gegnerische Dame muss weichen, dahinter fällt der Läufer.',
    en: 'Skewer: The enemy queen must move, and the bishop behind it falls.',
  },
  {
    name: '7QC3z, a queen that stands in front of its king',
    fen: '1r3k1r/2qb1pp1/p4n1p/1p1pb1P1/3N3P/2N1QP2/PPP1B3/2KR3R w - - 1 18',
    moves: 'g5f6 e5f4 e3f4 c7f4',
    side: 'black',
    de: 'Fesselung: Die gegnerische Dame kann nicht weg, dahinter steht der König.',
    en: 'Pin: The enemy queen cannot leave, the king stands behind it.',
  },
  {
    name: 'AaKVi, a pawn that stands in front of its king',
    fen: '6k1/Q4pp1/6qp/3b4/8/P4P2/2r3PN/4R1K1 w - - 1 37',
    moves: 'h2g4 c2g2 g1g2 g6g4',
    side: 'black',
    de: 'Fesselung: Der gegnerische Bauer kann nicht zurückschlagen, dahinter steht der König.',
    en: 'Pin: The enemy pawn cannot take back, the king stands behind it.',
  },
  {
    name: 'y0Utw, a fork',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2 e2g3',
    side: 'black',
    de: 'Gabel: Dein Springer greift König und Dame zugleich an.',
    en: 'Fork: Your knight attacks king and queen at once.',
  },
  {
    name: '4lluz, a fork of two rooks',
    fen: '1k4r1/pbpp4/1p1qn2p/3P3r/4N3/P2QB1P1/1P3P1P/R3R1K1 b - - 2 24',
    moves: 'd6d5 d3d5 h5d5 e4f6 g8g6 f6d5',
    side: 'white',
    de: 'Gabel: Dein Springer greift zwei Figuren zugleich an.',
    en: 'Fork: Your knight attacks two pieces at once.',
  },
  {
    name: 'W2kmg, a rook without cover',
    fen: '1R6/2pr4/5p2/R1k2r2/1p6/7P/6P1/6K1 b - - 1 44',
    moves: 'c5d6 a5f5',
    side: 'white',
    de: 'Hängende Figur: Der gegnerische Turm steht ungedeckt.',
    en: 'Hanging piece: The enemy rook has no cover.',
  },
  {
    name: '33VbG, a rook for a knight',
    fen: 'r2qk1n1/pp1np1b1/2p1r1p1/3p2Pp/3P1N2/2NQ4/PPP2PP1/R4RK1 b q - 5 13',
    moves: 'd7f8 f4e6 f8e6 d3g6',
    side: 'white',
    de: 'Hängende Figur: Der gegnerische Turm ist mehr wert als dein Springer.',
    en: 'Hanging piece: The enemy rook is worth more than your knight.',
  },
  {
    name: 'FAwvM, two pieces attack the knight, one covers it',
    fen: '3k4/p2bR3/1p3R2/3p1N1p/3P2pP/2P5/2P2qP1/2K5 w - - 4 36',
    moves: 'c1b2 d7f5 f6f5 f2f5',
    side: 'black',
    de: 'Hängende Figur: Der gegnerische Springer ist zu wenig gedeckt.',
    en: 'Hanging piece: The enemy knight has too little cover.',
  },
])('$name', ({ fen, moves, side, de: german, en: english }) => {
  const motif = why(play(fen, moves).first(), side, []).motif!;
  expect(sentence(motif, de)).toBe(german);
  expect(sentence(motif, en)).toBe(english);
});
