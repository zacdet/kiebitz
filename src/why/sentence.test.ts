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
    de: 'Dein Turm gibt Schach, nichts hilft dagegen.',
    en: 'Your rook gives check, and there is no defence.',
  },
  {
    name: 'APOq7, mate by two pieces at once',
    fen: '2k4r/1pp1b3/p1n5/5Rp1/4p1B1/2P1B1P1/PKP3r1/4R3 b - - 3 27',
    moves: 'g2g3 f5f8',
    side: 'white',
    de: 'Dein Turm und dein Läufer geben Schach, nichts hilft dagegen.',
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
    de: 'Abzug: Dein Springer macht deinem Läufer den Weg frei.',
    en: 'Discovered attack: Your knight clears the way for your bishop.',
  },
  {
    name: 'HzsBt, the pawn that clears the way becomes a queen',
    fen: '8/3k4/3P4/1p2P3/3B4/2P3p1/5p2/5Kb1 w - - 4 45',
    moves: 'd4e3 g3g2 f1g2 f2f1q g2f1 g1e3',
    side: 'black',
    de: 'Abzug: Dein Bauer macht deinem Läufer den Weg frei.',
    en: 'Discovered attack: Your pawn clears the way for your bishop.',
  },
  {
    name: 'rN8MA, a check keeps both rooks from taking back',
    fen: '8/5R2/1kp5/p6r/P1R2p2/1P1Nb1r1/2P1K3/8 w - - 1 42',
    moves: 'd3f4 h5h2 e2d3 e3f4',
    side: 'black',
    de: 'Abzug: Dein Turm gibt Schach, niemand kann zurückschlagen.',
    en: 'Discovered check: Your rook gives check, so nobody can take back.',
  },
  {
    name: 'BZxx6, a check gives a pawn the time to take a bishop',
    fen: '8/pB6/1p6/3P1Kb1/P7/2P5/3r2k1/8 b - - 1 57',
    moves: 'g5e7 d5d6 g2f2 d6e7',
    side: 'white',
    de: 'Abzug: Dein Läufer gibt Schach, so fällt der gegnerische Läufer.',
    en: 'Discovered check: Your bishop gives check, so the enemy bishop falls.',
  },
  {
    name: 'WHz8z, the king has to move',
    fen: '8/8/5P2/1p6/1P6/2P1k3/r7/4KR2 w - - 3 43',
    moves: 'e1d1 a2a1 d1c2 a1f1',
    side: 'black',
    de: 'Spieß: Weicht der König des Gegners, fällt sein Turm dahinter.',
    en: 'Skewer: If the enemy king moves, the rook behind it falls.',
  },
  {
    name: 'pJjNJ, the queen has to move',
    fen: '3r2k1/1rp2p2/2p3p1/q6p/7P/R3QP2/2P3P1/2K1R3 b - - 2 26',
    moves: 'a5b4 a3b3 b4h4 b3b7',
    side: 'white',
    de: 'Spieß: Weicht die Dame des Gegners, fällt sein Turm dahinter.',
    en: 'Skewer: If the enemy queen moves, the rook behind it falls.',
  },
  {
    name: '7QC3z, a queen that stands in front of its king',
    fen: '1r3k1r/2qb1pp1/p4n1p/1p1pb1P1/3N3P/2N1QP2/PPP1B3/2KR3R w - - 1 18',
    moves: 'g5f6 e5f4 e3f4 c7f4',
    side: 'black',
    de: 'Fesselung: Die gegnerische Dame muss vor ihrem König bleiben.',
    en: 'Pin: The enemy queen cannot leave, its king stands behind it.',
  },
  {
    name: 'AaKVi, a pawn that stands in front of its king',
    fen: '6k1/Q4pp1/6qp/3b4/8/P4P2/2r3PN/4R1K1 w - - 1 37',
    moves: 'h2g4 c2g2 g1g2 g6g4',
    side: 'black',
    de: 'Fesselung: Der gegnerische Bauer darf nicht zurückschlagen.',
    en: 'Pin: The enemy pawn cannot take back, its king stands behind it.',
  },
  {
    name: 'y0Utw, a fork',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2 e2g3',
    side: 'black',
    de: 'Gabel: Dein Springer greift König und Dame des Gegners an.',
    en: 'Fork: Your knight attacks the enemy king and queen.',
  },
  {
    name: '4lluz, a fork of two rooks',
    fen: '1k4r1/pbpp4/1p1qn2p/3P3r/4N3/P2QB1P1/1P3P1P/R3R1K1 b - - 2 24',
    moves: 'd6d5 d3d5 h5d5 e4f6 g8g6 f6d5',
    side: 'white',
    de: 'Gabel: Dein Springer greift zwei Figuren des Gegners an.',
    en: 'Fork: Your knight attacks two enemy pieces at once.',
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
    de: 'Hängende Figur: Der gegnerische Turm zählt mehr als dein Springer.',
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
  const motif = why(play(fen, moves).first(), side, { area: 'tactics', themes: [] }).motif!;
  expect(sentence(motif, de)).toBe(german);
  expect(sentence(motif, en)).toBe(english);
});

// What the app says about a wrong move. The queen changes the words around her in German.
test.each<{ reason: Parameters<typeof sentence>[0]; de: string; en: string }>([
  {
    reason: 'opponentMates',
    de: 'Nach deinem Zug setzt der Gegner matt.',
    en: 'After your move, the opponent gives mate.',
  },
  {
    reason: { says: 'mateThreatened', pieces: [] },
    de: 'Das Matt drohte schon vorher.',
    en: 'That mate was already a threat.',
  },
  {
    reason: { says: 'threatened', pieces: ['rook'] },
    de: 'Das drohte schon vorher: Dein Turm fällt.',
    en: 'That was already a threat: Your rook falls.',
  },
  {
    reason: { says: 'threatened', pieces: ['queen'] },
    de: 'Das drohte schon vorher: Deine Dame fällt.',
    en: 'That was already a threat: Your queen falls.',
  },
  {
    reason: { says: 'covered', pieces: ['knight', 'pawn'] },
    de: 'Dein Springer fällt, weil dein Bauer ihn nicht mehr deckt.',
    en: 'Your knight falls because your pawn no longer covers it.',
  },
  {
    reason: { says: 'covered', pieces: ['queen', 'rook'] },
    de: 'Deine Dame fällt, weil dein Turm sie nicht mehr deckt.',
    en: 'Your queen falls because your rook no longer covers it.',
  },
  {
    reason: { says: 'covered', pieces: ['bishop', 'queen'] },
    de: 'Dein Läufer fällt, weil deine Dame ihn nicht mehr deckt.',
    en: 'Your bishop falls because your queen no longer covers it.',
  },
  {
    reason: { says: 'stoodInFront', pieces: ['queen', 'pawn'] },
    de: 'Deine Dame fällt, weil dein Bauer nicht mehr davor steht.',
    en: 'Your queen falls because your pawn no longer shields it.',
  },
  {
    reason: { says: 'stoodInFront', pieces: ['rook', 'queen'] },
    de: 'Dein Turm fällt, weil deine Dame nicht mehr davor steht.',
    en: 'Your rook falls because your queen no longer shields it.',
  },
  {
    reason: { says: 'coveredBySame', pieces: ['pawn'] },
    de: 'Dein Bauer fällt, weil ein anderer ihn nicht mehr deckt.',
    en: 'Your pawn falls because another one no longer covers it.',
  },
  {
    reason: { says: 'coveredBySame', pieces: ['queen'] },
    de: 'Deine Dame fällt, weil eine andere sie nicht mehr deckt.',
    en: 'Your queen falls because another one no longer covers it.',
  },
  {
    reason: { says: 'sameInFront', pieces: ['rook'] },
    de: 'Dein Turm fällt, weil ein anderer nicht mehr davor steht.',
    en: 'Your rook falls because another one no longer shields it.',
  },
  {
    reason: { says: 'sameInFront', pieces: ['queen'] },
    de: 'Deine Dame fällt, weil eine andere nicht mehr davor steht.',
    en: 'Your queen falls because another one no longer shields it.',
  },
  {
    reason: { says: 'threatened', pieces: ['pawn'] },
    de: 'Das drohte schon vorher: Dein Bauer fällt.',
    en: 'That was already a threat: Your pawn falls.',
  },
  {
    reason: { says: 'newSquare', pieces: ['knight'] },
    de: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    en: 'Your knight gets taken on its new square.',
  },
  {
    reason: { says: 'newSquare', pieces: ['queen'] },
    de: 'Deine Dame wird auf dem neuen Feld geschlagen.',
    en: 'Your queen gets taken on its new square.',
  },
  {
    reason: { says: 'theirsGetsThrough', pieces: [] },
    de: 'Freibauer: Der gegnerische Bauer wird zur Dame.',
    en: 'Passed pawn: The enemy pawn becomes a queen.',
  },
  {
    reason: { says: 'theirsClearsTheWay', pieces: ['bishop', 'queen', 'rook'] },
    de: 'Abzug: Der Gegner öffnet den Weg zu deiner Dame.',
    en: 'Discovered attack: The enemy bishop opens the way to your queen.',
  },
  {
    reason: { says: 'theirsClearsTheWay', pieces: ['queen', 'rook', 'bishop'] },
    de: 'Abzug: Der Gegner öffnet den Weg zu deinem Turm.',
    en: 'Discovered attack: The enemy queen opens the way to your rook.',
  },
  {
    reason: { says: 'theirsGainsTime', pieces: ['rook', 'queen'] },
    de: 'Abzug: Der gegnerische Turm gibt Schach, so fällt deine Dame.',
    en: 'Discovered check: The enemy rook gives check, so your queen falls.',
  },
  {
    reason: { says: 'theirsGainsTime', pieces: ['queen', 'knight'] },
    de: 'Abzug: Die gegnerische Dame gibt Schach, so fällt dein Springer.',
    en: 'Discovered check: The enemy queen gives check, so your knight falls.',
  },
  {
    reason: { says: 'yoursHasToMove', pieces: ['king', 'rook'] },
    de: 'Spieß: Weicht dein König, fällt dein Turm dahinter.',
    en: 'Skewer: If your king moves, your rook behind it falls.',
  },
  {
    reason: { says: 'yoursHasToMove', pieces: ['queen', 'queen'] },
    de: 'Spieß: Weicht deine Dame, fällt deine Dame dahinter.',
    en: 'Skewer: If your queen moves, your queen behind it falls.',
  },
  {
    reason: { says: 'yoursCannotTakeBack', pieces: ['pawn'] },
    de: 'Fesselung: Dein Bauer darf nicht zurückschlagen.',
    en: 'Pin: Your pawn cannot take back, your king stands behind it.',
  },
  {
    reason: { says: 'yoursCannotTakeBack', pieces: ['queen'] },
    de: 'Fesselung: Deine Dame darf nicht zurückschlagen.',
    en: 'Pin: Your queen cannot take back, your king stands behind it.',
  },
  {
    reason: { says: 'yoursCannotLeave', pieces: ['rook'] },
    de: 'Fesselung: Dein Turm muss vor seinem König bleiben.',
    en: 'Pin: Your rook cannot leave, your king stands behind it.',
  },
  {
    reason: { says: 'yoursCannotLeave', pieces: ['queen'] },
    de: 'Fesselung: Deine Dame muss vor ihrem König bleiben.',
    en: 'Pin: Your queen cannot leave, your king stands behind it.',
  },
  {
    reason: { says: 'theirsAttacksBoth', pieces: ['knight', 'queen', 'rook'] },
    de: 'Gabel: Der gegnerische Springer greift Dame und Turm an.',
    en: 'Fork: The enemy knight attacks your queen and rook.',
  },
  {
    reason: { says: 'theirsAttacksBoth', pieces: ['queen', 'king', 'queen'] },
    de: 'Gabel: Die gegnerische Dame greift König und Dame an.',
    en: 'Fork: The enemy queen attacks your king and queen.',
  },
  {
    reason: { says: 'theirsAttacksTwo', pieces: ['knight'] },
    de: 'Gabel: Der gegnerische Springer greift zwei deiner Figuren an.',
    en: 'Fork: The enemy knight attacks two of your pieces.',
  },
  {
    reason: { says: 'theirsAttacksTwo', pieces: ['queen'] },
    de: 'Gabel: Die gegnerische Dame greift zwei deiner Figuren an.',
    en: 'Fork: The enemy queen attacks two of your pieces.',
  },
  {
    reason: { says: 'trapped', pieces: ['knight'] },
    de: 'Dein Springer ist gefangen und fällt.',
    en: 'Your knight is trapped and falls.',
  },
  {
    reason: { says: 'trapped', pieces: ['queen'] },
    de: 'Deine Dame ist gefangen und fällt.',
    en: 'Your queen is trapped and falls.',
  },
  {
    reason: { says: 'heldOffMate', pieces: ['bishop'] },
    de: 'Dein Läufer hielt vorher das Matt auf.',
    en: 'Before, your bishop held off the mate.',
  },
  {
    reason: { says: 'heldOffMate', pieces: ['queen'] },
    de: 'Deine Dame hielt vorher das Matt auf.',
    en: 'Before, your queen held off the mate.',
  },
  {
    reason: { says: 'walksIntoMate', pieces: [] },
    de: 'Dein König läuft ins Matt.',
    en: 'Your king walks into the mate.',
  },
  {
    reason: { says: 'takesEscape', pieces: ['pawn'] },
    de: 'Dein Bauer nimmt deinem König das Fluchtfeld, so wird er matt.',
    en: 'Your pawn takes your king’s escape square, so it is mate.',
  },
  {
    reason: { says: 'takesEscape', pieces: ['queen'] },
    de: 'Deine Dame nimmt deinem König das Fluchtfeld, so wird er matt.',
    en: 'Your queen takes your king’s escape square, so it is mate.',
  },
  {
    reason: { says: 'standsInTheWay', pieces: ['rook'] },
    de: 'Dein Turm steht jetzt im Weg, so wird dein König matt.',
    en: 'Your rook is in the way now, so your king is mated.',
  },
  {
    reason: { says: 'standsInTheWay', pieces: ['queen'] },
    de: 'Deine Dame steht jetzt im Weg, so wird dein König matt.',
    en: 'Your queen is in the way now, so your king is mated.',
  },
  {
    reason: { says: 'mateAtOnce', pieces: [], moves: 1 },
    de: 'Du konntest sofort mattsetzen.',
    en: 'You could have given mate at once.',
  },
  {
    reason: { says: 'mateIn', pieces: [], moves: 3 },
    de: 'Du hattest Matt in 3 Zügen.',
    en: 'You had mate in 3 moves.',
  },
  {
    reason: { says: 'notTakenBack', pieces: [] },
    de: 'Du hast nicht zurückgeschlagen.',
    en: 'You did not take back.',
  },
  {
    reason: { says: 'wasUncovered', pieces: ['rook', 'pawn'] },
    de: 'Du konntest den ungedeckten Turm schlagen.',
    en: 'You could have taken the uncovered rook.',
  },
  {
    reason: { says: 'wasUncovered', pieces: ['queen', 'king'] },
    de: 'Du konntest die ungedeckte Dame schlagen.',
    en: 'You could have taken the uncovered queen.',
  },
  {
    reason: { says: 'couldTake', pieces: ['queen', 'bishop'] },
    de: 'Dein Läufer konnte die Dame schlagen.',
    en: 'Your bishop could have taken the queen.',
  },
  {
    reason: { says: 'couldTake', pieces: ['rook', 'knight'] },
    de: 'Dein Springer konnte den Turm schlagen.',
    en: 'Your knight could have taken the rook.',
  },
  {
    reason: { says: 'wasTooWeak', pieces: ['knight', 'queen'] },
    de: 'Der gegnerische Springer war zu schwach gedeckt.',
    en: 'The enemy knight had too little cover.',
  },
  {
    reason: { says: 'wasTooWeak', pieces: ['queen', 'queen'] },
    de: 'Die gegnerische Dame war zu schwach gedeckt.',
    en: 'The enemy queen had too little cover.',
  },
  {
    reason: { says: 'wouldGetThrough', pieces: [] },
    de: 'Dein Bauer wäre zur Dame geworden.',
    en: 'Your pawn would have become a queen.',
  },
  {
    reason: { says: 'wouldClearTheWay', pieces: ['knight', 'bishop', 'queen'] },
    de: 'Abzug: Dein Springer gibt deinem Läufer den Weg zur gegnerischen Dame frei.',
    en: 'Discovered attack: Your knight opens your bishop’s way to the enemy queen.',
  },
  {
    reason: { says: 'wouldClearTheWay', pieces: ['pawn', 'queen', 'rook'] },
    de: 'Abzug: Dein Bauer gibt deiner Dame den Weg zum gegnerischen Turm frei.',
    en: 'Discovered attack: Your pawn opens your queen’s way to the enemy rook.',
  },
  {
    reason: { says: 'wouldHaveToMove', pieces: ['king', 'queen'] },
    de: 'Spieß: Der König muss weichen, dahinter fällt die Dame.',
    en: 'Skewer: The king has to move, and the queen behind it falls.',
  },
  {
    reason: { says: 'wouldHaveToMove', pieces: ['queen', 'rook'] },
    de: 'Spieß: Die Dame muss weichen, dahinter fällt der Turm.',
    en: 'Skewer: The queen has to move, and the rook behind it falls.',
  },
  {
    reason: { says: 'couldNotTakeBack', pieces: ['pawn'] },
    de: 'Fesselung: Der gegnerische Bauer durfte nicht zurückschlagen.',
    en: 'Pin: The enemy pawn was not allowed to take back.',
  },
  {
    reason: { says: 'wouldAttackBoth', pieces: ['queen', 'king', 'rook'] },
    de: 'Gabel: Deine Dame greift König und Turm an.',
    en: 'Fork: Your queen attacks the king and the rook.',
  },
])('$de', ({ reason, de: german, en: english }) => {
  expect(sentence(reason, de)).toBe(german);
  expect(sentence(reason, en)).toBe(english);
});

test('to an older version of the app, a reason that it does not know is not certain', () => {
  const says = 'fromLater' as 'newSquare';
  expect(sentence({ says, pieces: ['queen'] }, de)).toBe('Grund nicht sicher');
});
