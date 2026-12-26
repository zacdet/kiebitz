import type { Color, SquareName } from 'chessops/types';
import { makeSquare } from 'chessops/util';
import { expect, test } from 'vitest';
import type { Mark } from '../board/marks';
import { motifs, type Kind } from './motifs';
import { play } from './play.test-support';

interface Case {
  /** The puzzle at Lichess, and what there is to see in it. */
  name: string;
  fen: string;
  moves: string;
  side: Color;
  /** How many moves are on the board when the motif can be seen. */
  ply: number;
  /** And how many when it has won something, unless the line ends before. */
  paysOff?: number;
  /** Arrows like "e2g1" and circles like "g3". */
  shows: string;
  /** Where the piece stood that falls. There is none for a mate or for a pawn that gets through. */
  falls?: SquareName;
}

const shown = (mark: Mark): string =>
  mark.kind === 'arrow'
    ? makeSquare(mark.from) + makeSquare(mark.to)
    : (makeSquare(mark.square) satisfies SquareName);

/** What a kind of motif shows: when it can be seen and pays off, the marks, and what falls. */
const found = (kind: Kind, { fen, moves, side }: Pick<Case, 'fen' | 'moves' | 'side'>) =>
  motifs(play(fen, moves).first(), side)
    .filter((motif) => motif.kind === kind)
    .map(({ ply, paysOff, marks, falls }) => ({
      ply,
      paysOff,
      shows: marks.map(shown).sort().join(' '),
      falls: falls === undefined ? undefined : makeSquare(falls),
    }));

const marks = (kind: Kind, cases: Case[]) =>
  test.each(cases)(`${kind} is marked: $name`, (example) => {
    const { ply, paysOff, shows, falls } = example;
    expect(found(kind, example)).toEqual([{ ply, paysOff, shows, falls }]);
  });

const noMarks = (kind: Kind, cases: Pick<Case, 'name' | 'fen' | 'moves' | 'side'>[]) =>
  test.each(cases)(`${kind} is not marked: $name`, (example) => {
    expect(found(kind, example)).toEqual([]);
  });

// Puzzles from Lichess, a few only from a later move on or without the last moves. The squares were
// read off the board by hand. The positions without marks look much the same: there is a check, a
// fork, a pin, but it is not what wins anything, or the solution does not show that it is.

marks('mate', [
  {
    name: '84dS5, the bishop covers the rook',
    fen: '4kb1r/1Q4pp/pB3p2/q3n3/1p6/2P4P/PP3P1P/2KR4 b k - 0 17',
    moves: 'a5a2 d1d8',
    side: 'white',
    ply: 2,
    paysOff: 2,
    shows: 'd8e8 e8',
  },
  {
    name: '4byem, castling gives mate',
    fen: 'r3k2r/pp3ppp/2p1n3/4bb2/8/2K1PPP1/PP2Qq1P/RNB2BNR w kq - 5 15',
    moves: 'c3d2 e8c8',
    side: 'black',
    ply: 2,
    paysOff: 2,
    shows: 'd2 d8d2',
  },
  {
    name: 'BQn7c, in the middle of the board',
    fen: 'r7/8/2R5/2pP1k2/2P4P/2b2K2/p7/3B4 b - - 2 44',
    moves: 'a2a1q d1c2 f5e5 c6e6 e5d4 e6e4',
    side: 'white',
    ply: 6,
    paysOff: 6,
    shows: 'd4 e4d4',
  },
  {
    name: 'APOq7, two pieces give check',
    fen: '2k4r/1pp1b3/p1n5/5Rp1/4p1B1/2P1B1P1/PKP3r1/4R3 b - - 3 27',
    moves: 'g2g3 f5f8',
    side: 'white',
    ply: 2,
    paysOff: 2,
    shows: 'c8 f8c8 g4c8',
  },
]);

noMarks('mate', [
  {
    name: '00eQx, the king can step aside',
    fen: '5r1k/R5bp/6p1/p2Bq3/p3P3/6PK/7P/4Q3 w - - 7 39',
    moves: 'a7a5 e5h5 h3g2 h5f3',
    side: 'black',
  },
  {
    name: '0BD30, the rook can step in between',
    fen: '5r1k/2q2prp/4p2Q/3pNp2/3P1P2/1nP2R2/4R1PP/6K1 b - - 2 29',
    moves: 'f7f6 e5g6 g7g6 h6f8',
    side: 'white',
  },
  {
    name: '61CZt, the rook that gives check can be taken',
    fen: '1k5r/ppp3p1/5pQ1/1P1q4/3P1PK1/6P1/P6r/R3R3 b - - 1 30',
    moves: 'h2h6 e1e8 d5d8 e8d8',
    side: 'white',
  },
]);

marks('passedPawn', [
  {
    name: 'u8GDF, one step away',
    fen: '8/ppR2p2/5k2/8/8/1P6/P4Pp1/4K3 w - - 0 35',
    moves: 'e1e2 g2g1q',
    side: 'black',
    ply: 1,
    paysOff: 2,
    shows: 'g1 g2g1',
  },
  {
    name: 'xOwRF, two steps away',
    fen: '8/8/4P3/p2k4/1p1pn3/1P3KB1/P7/8 b - - 0 45',
    moves: 'e4g3 e6e7 g3e4 e7e8q',
    side: 'white',
    ply: 1,
    paysOff: 4,
    shows: 'e6e8 e8',
  },
  {
    name: 't6QEG, the pawn takes a knight on the last rank',
    fen: '5k2/p3b2P/2q1pn2/6Q1/3Pp3/2N5/Pr6/K5R1 b - - 1 35',
    moves: 'b2h2 g5g8 f6g8 h7g8q',
    side: 'white',
    ply: 3,
    paysOff: 4,
    shows: 'g8 h7g8',
  },
  {
    name: 'LiQ8j, the solution ends one step before',
    fen: '8/1r6/6PK/8/pk6/8/8/R7 b - - 4 54',
    moves: 'b7b6 a1b1 b4a5 b1b6 a5b6 g6g7',
    side: 'white',
    ply: 5,
    shows: 'g6g8 g8',
  },
  {
    name: 'mJzHf, from where the pawn starts to run',
    fen: '8/8/8/8/3p2PP/3k1P2/5K2/8 w - - 0 44',
    moves: 'f2e1 d3c2 e1f2 d4d3 h4h5 d3d2',
    side: 'black',
    ply: 3,
    shows: 'd1 d4d1',
  },
  {
    name: 'uOG3c, after the pawn in its way has taken another one',
    fen: '8/3k1p2/2p4p/2P1PP2/ppPK1P1P/8/P7/8 w - - 0 34',
    moves: 'h4h5 a4a3 d4d3 b4b3 a2b3 a3a2',
    side: 'black',
    ply: 5,
    shows: 'a1 a3a1',
  },
  {
    name: 'RMrYc, after its king has cleared the way',
    fen: '8/7p/6p1/6KP/6P1/5k2/8/8 b - - 0 47',
    moves: 'f3g3 h5h6 g3h3 g5f6 h3g4 f6g7 g4f5 g7h7 f5f6 h7g8 g6g5 h6h7',
    side: 'white',
    ply: 11,
    shows: 'h6h8 h8',
  },
  {
    name: 'BHzv3, after it has passed the last pawn that could take it',
    fen: '8/5p2/8/3PP3/1pK1k3/3N4/4n3/8 b - - 0 45',
    moves: 'b4b3 e5e6 e2f4 e6e7',
    side: 'white',
    ply: 3,
    shows: 'e6e8 e8',
  },
  {
    name: 'Z8TEn, after the pawn has taken the rook',
    fen: '2r5/R2k2pp/4p2b/1P1pP3/8/3K2P1/2p4P/2N5 b - - 2 35',
    moves: 'c8c7 b5b6 c7a7 b6a7',
    side: 'white',
    ply: 4,
    shows: 'a7a8 a8',
  },
  {
    name: '8R1LK, the first pawn is taken, the second gets through',
    fen: '8/8/3k4/2R3P1/4P3/P1ppB3/4r3/3K4 w - - 6 63',
    moves: 'e3g1 c3c2 c5c2 d3c2 d1e2 c2c1q',
    side: 'black',
    ply: 5,
    paysOff: 6,
    shows: 'c1 c2c1',
  },
  {
    name: '84iNP, a new queen that gives itself up only puts it off',
    fen: '8/8/1P1k4/8/4P1Q1/6Kp/8/2q5 w - - 4 51',
    moves: 'g4f4 c1f4 g3f4 h3h2 b6b7 d6c7',
    side: 'black',
    ply: 3,
    shows: 'h1 h3h1',
  },
]);

noMarks('passedPawn', [
  {
    name: '21aIg, the king reaches the pawn',
    fen: '8/5p2/2k1n1p1/2P1P1P1/4K3/4B3/8/8 b - - 6 58',
    moves: 'e6c5 e3c5 c6c5 e5e6 c5d6 e6f7',
    side: 'white',
  },
  {
    name: '2Uakt, the rook stops the pawn from behind',
    fen: '8/8/1k2B3/1p1pKP2/p1p5/P1P5/1r6/8 b - - 0 52',
    moves: 'b2b3 f5f6 b3c3 f6f7',
    side: 'white',
  },
  {
    name: '0SZMy, the king takes the pawn',
    fen: '8/1p6/4k3/P4pPp/5K2/P4P2/8/8 w - - 0 39',
    moves: 'g5g6 h5h4 f4e3 e6f6 f3f4 f6g6 e3f2 g6h5 f2f3 h4h3 f3g3 h3h2',
    side: 'black',
  },
  {
    name: '5MqIC, it is a rook that goes on',
    fen: '3r3k/p1p2Bp1/7p/4b3/5q2/1Q5P/PPP2PP1/R4K2 w - - 3 22',
    moves: 'b3g3 f4g3 f2g3 d8f8',
    side: 'black',
  },
  {
    name: '1V1TV, the king stops the pawn, which can only take the rook',
    fen: '4r1k1/pp3pp1/2p2P2/3p4/6Q1/6PP/P1q5/5RK1 b - - 0 27',
    moves: 'c2g6 g4g6 f7g6 f6f7',
    side: 'white',
  },
  {
    name: '4rrbo, the new knight is taken at once',
    fen: '8/PR5P/1n6/1B3k2/1P1pp3/2P1K3/5p1r/8 w - - 0 52',
    moves: 'c3d4 f2f1n b5f1 b6d5',
    side: 'black',
  },
  {
    name: '6H5QX, a rook gives itself up for the pawn',
    fen: 'r7/8/1RP5/p7/1p4P1/8/k4K2/8 w - - 0 43',
    moves: 'g4g5 b4b3 c6c7 b3b2',
    side: 'black',
  },
  {
    name: '3fwuV, the king stands in front of the pawn',
    fen: '1k6/1p1r2p1/P4bp1/1R6/1B1pp2r/2p4P/2P2PP1/R5K1 b - - 2 31',
    moves: 'd4d3 b4d6 d7d6 a6b7 h4h8 a1a8 b8c7 a8h8 d6d8 h8d8',
    side: 'white',
  },
  {
    name: 'H8cOC, a rook takes the new queen at once',
    fen: '8/3P4/6kp/p4R1R/P1P2p2/4bK2/3p4/1r6 w - - 0 73',
    moves: 'f5d5 d2d1q d5d1 b1d1',
    side: 'black',
  },
  {
    name: 'eqmrB, the solution ends one step before, but a bishop can take the new queen',
    fen: '8/2B5/8/p7/P3k2p/P1b3p1/4K1P1/8 w - - 0 56',
    moves: 'c7d8 h4h3 g2h3 c3d4 d8c7 g3g2',
    side: 'black',
  },
  {
    name: 'kAkzg, a queen takes the pawn, and what takes her back is no pawn',
    fen: '8/5K2/3kPQ2/5q2/3p4/8/8/8 b - - 7 59',
    moves: 'f5h7 f7f8 h7e4 e6e7 d6d7 f6f7',
    side: 'white',
  },
  {
    name: 'laqe2, straight on it would fall, the pawn has to take the rook',
    fen: '7r/5k1P/6P1/5P1K/8/8/8/8 b - - 0 54',
    moves: 'f7g7 h5g5 h8f8 f5f6 g7h8 g6g7',
    side: 'white',
  },
  {
    name: 'oqO3s, the pawn gives mate before it gets through',
    fen: '2k5/2P5/p1KP4/P6p/8/5P2/6p1/8 b - - 0 48',
    moves: 'g2g1q d6d7',
    side: 'white',
  },
]);

marks('hangingPiece', [
  {
    name: 'W2kmg, a rook without cover',
    fen: '1R6/2pr4/5p2/R1k2r2/1p6/7P/6P1/6K1 b - - 1 44',
    moves: 'c5d6 a5f5',
    side: 'white',
    ply: 1,
    paysOff: 2,
    shows: 'a5f5 f5',
    falls: 'f5',
  },
  {
    name: '33VbG, a rook for a knight',
    fen: 'r2qk1n1/pp1np1b1/2p1r1p1/3p2Pp/3P1N2/2NQ4/PPP2PP1/R4RK1 b q - 5 13',
    moves: 'd7f8 f4e6 f8e6 d3g6',
    side: 'white',
    ply: 1,
    paysOff: 2,
    shows: 'e6 f4e6',
    falls: 'e6',
  },
  {
    name: 'GNcNb, a queen for a bishop',
    fen: '8/p4pkp/1b2Rp2/8/8/2N2bP1/PnPQ3P/7K w - - 0 30',
    moves: 'd2g2 f3g2 h1g2 f7e6',
    side: 'black',
    ply: 1,
    paysOff: 2,
    shows: 'f3g2 g2',
    falls: 'g2',
  },
  {
    name: '6VAJm, there is time to take back the other rook later',
    fen: '6k1/p2r2p1/5r1p/4p3/4N2P/1P2K1P1/P2R1P2/8 b - - 2 36',
    moves: 'd7d2 e4f6 g8f7 e3d2',
    side: 'white',
    ply: 1,
    paysOff: 2,
    shows: 'e4f6 f6',
    falls: 'f6',
  },
]);

noMarks('hangingPiece', [
  {
    name: '02ULn, queen for queen',
    fen: '6k1/2p4p/p4Q2/1pq5/4K3/8/PP5P/8 b - - 8 41',
    moves: 'c5d6 f6d6 c7d6 e4d5',
    side: 'white',
  },
  {
    name: 'gayoX, only takes back the rook',
    fen: '2rr1k2/2R2ppp/p1pP4/1p6/8/5P2/P4PKP/3R4 w - - 4 27',
    moves: 'c7c8 d8c8 d6d7 c8d8',
    side: 'black',
  },
  {
    name: '06s9Z, the bishop has cover, the rook falls after it',
    fen: '8/p4p2/3k1b2/P6P/7r/5RK1/6P1/8 b - - 5 56',
    moves: 'd6e6 f3f6 e6f6 g3h4',
    side: 'white',
  },
  {
    name: '2f3H4, queen for queen, whatever the pawn does later',
    fen: '8/8/6pK/4P3/3Q2q1/6kp/8/8 w - - 1 68',
    moves: 'd4g4 g3g4 e5e6 h3h2 e6e7 h2h1q',
    side: 'black',
  },
  {
    name: 'WoBNN, the knight costs a rook on another square',
    fen: '2brr1k1/pp3pbp/1qp2np1/8/2P1p2B/2N1P2P/PPQ1BPP1/R4RK1 w - - 4 16',
    moves: 'c3e4 f6e4 h4d8 b6d8',
    side: 'black',
  },
  {
    name: 'GQfi6, queen for queen, on another square',
    fen: 'r1b1kb1r/p2p1pp1/1p2p2p/4P3/3QB3/8/PPP2PqP/RN2K2R b KQkq - 1 12',
    moves: 'f8c5 e4g2 c5d4 c2c3',
    side: 'white',
  },
  {
    name: '45LUV, the rook costs the queen',
    fen: '2b2rk1/p1p1qppp/2B5/2nQP3/8/2N5/P1r2PPP/2R2RK1 b - - 1 15',
    moves: 'c8e6 c1c2 e6d5 c3d5 e7e5 c2c5',
    side: 'white',
  },
]);

marks('skewer', [
  {
    name: 'WHz8z, the rook behind the king',
    fen: '8/8/5P2/1p6/1P6/2P1k3/r7/4KR2 w - - 3 43',
    moves: 'e1d1 a2a1 d1c2 a1f1',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'a1f1 f1',
    falls: 'f1',
  },
  {
    name: '44SOn, the rook behind the queen',
    fen: 'r2qk2r/p4p2/2p1p2p/3p2pQ/3P4/2P3B1/P1P2PPP/4RK2 b kq - 0 18',
    moves: 'd8f6 g3e5 f6g6 h5g6 f7g6 e5h8',
    side: 'white',
    ply: 2,
    paysOff: 6,
    shows: 'e5h8 h8',
    falls: 'h8',
  },
  {
    name: '0xP8W, the queen behind the king, from where a rook stood',
    fen: '7k/pp2Q2p/6p1/2pP4/3b4/8/Pq1KR1PP/8 w - - 6 32',
    moves: 'd2d3 c5c4 d3e4 b2e2 e4d4 e2e7',
    side: 'black',
    ply: 4,
    paysOff: 6,
    shows: 'e2e7 e7',
    falls: 'e7',
  },
  {
    name: 'ZFF1P, the rooks are traded first, but the queen is still attacked',
    fen: '1r2r3/3q2k1/p2p2p1/2pPbp1p/2P5/7P/P1B1RPP1/3QR1K1 b - - 2 27',
    moves: 'b8b2 c2a4 b2e2 e1e2 d7d8 a4e8',
    side: 'white',
    ply: 2,
    paysOff: 6,
    shows: 'a4e8 e8',
    falls: 'e8',
  },
]);

noMarks('skewer', [
  {
    name: '1uCQ7, the king covers the rook behind it',
    fen: '6R1/8/8/4pr2/4K2k/5P2/8/8 b - - 17 61',
    moves: 'f5h5 g8g1 h5h6 g1h1 h4g5 h1h6',
    side: 'white',
  },
  {
    name: 'Z5Bj1, the king covers the rook, which falls only two checks later',
    fen: '1rb2kr1/pp3p2/4pb2/8/1Q3P1q/P4R1P/1PB3PK/3R4 b - - 8 27',
    moves: 'f6e7 d1d8 f8g7 b4c3 e7f6 f3g3',
    side: 'white',
  },
  {
    name: '0eW3p, the king takes the rook first',
    fen: '8/6p1/5p2/7k/5R1P/4PK2/3r1P2/8 w - - 0 44',
    moves: 'f4g4 d2f2 f3g3 f2g2 g3g2 h5g4',
    side: 'black',
  },
  {
    name: '3rBUF, only a pawn behind the king',
    fen: '3r2k1/4R3/6p1/1p1q1p2/2p5/2P1QPP1/7P/6K1 w - - 1 38',
    moves: 'e3h6 d5d1 g1g2 d8d2 h6d2 d1d2',
    side: 'black',
  },
  {
    name: '5oGNm, the bishop in front is worth less than the rook',
    fen: 'r6k/1b1P2bp/p5p1/5p2/5P2/1B6/1P4PP/4R1K1 b - - 0 26',
    moves: 'b7c6 b3d5 c6d7 d5a8',
    side: 'white',
  },
  {
    name: '0YZLB, the rook in front has cover',
    fen: '5r1k/q1p3p1/p3Q3/3P3p/N7/P6P/5rP1/R3R1K1 w - - 1 28',
    moves: 'e6e3 f2f1 g1h2 a7e3 e1e3 f1a1',
    side: 'black',
  },
  {
    name: '998HM, the rook in front has cover too, and only leaves to stop a check',
    fen: '1k3r1r/pp4p1/8/4P2p/2Qp2q1/N4n2/PPP1R1PP/3R3K w - - 2 23',
    moves: 'g2f3 g4f3 e2g2 f3d1',
    side: 'black',
  },
  {
    name: '2R8NJ, the rook stood on the file before',
    fen: '1r3k2/3b4/p3p3/5pq1/3b4/6PQ/PP2RP1P/3R2K1 b - - 1 30',
    moves: 'b8b2 e2b2 d4b2 d1d7 g5c1 h3f1',
    side: 'white',
  },
  {
    name: '3ClHq, it is a rook that takes behind the queen',
    fen: '3r4/p2P2k1/4qr1p/1p6/4p1pQ/6R1/PP3P2/K2R4 b - - 3 35',
    moves: 'd8d7 h4g4 g7f8 d1d7 e6g4 g3g4',
    side: 'white',
  },
  {
    name: 'WHz8z again, the line ends before the rook falls',
    fen: '8/8/5P2/1p6/1P6/2P1k3/r7/4KR2 w - - 3 43',
    moves: 'e1d1 a2a1 d1c2',
    side: 'black',
  },
  {
    name: 'eII5g, the rook could be taken, but then a pawn gets through',
    fen: '5rk1/2Q2pp1/1pP1pb1p/1q1p4/3P4/3KPN2/5PPP/5B1R w - - 0 21',
    moves: 'd3d2 b5b2 d2d1 f8a8 f1a6 b2a1',
    side: 'black',
  },
]);

marks('discoveredAttack', [
  {
    name: 'W5U35, the knight opens the way to the queen',
    fen: 'r2qk2r/ppp1ppb1/3p2pp/3Pn2P/2PnP3/5P2/PP2BP2/RNBQK2R w KQkq - 0 12',
    moves: 'd1d4 e5f3 e2f3 g7d4',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'd4 g7d4',
    falls: 'd4',
  },
  {
    name: 'QtFVj, the queen takes the knight on its way and falls',
    fen: '8/p2b4/1kp1p3/8/8/1pqNQKP1/7P/8 b - - 3 39',
    moves: 'b6b7 d3c5 c3c5 e3c5',
    side: 'white',
    ply: 2,
    paysOff: 4,
    shows: 'c3 e3c3',
    falls: 'c3',
  },
  {
    name: '22VFG, the check keeps the queen from taking back',
    fen: '2k1r3/p7/1qnp4/1b3p2/3N1P1p/2B3bP/P1Q3B1/5R1K b - - 3 32',
    moves: 'c6d4 c3d4 b6c7 c2f5',
    side: 'white',
    ply: 2,
    paysOff: 2,
    shows: 'c2c8 d4',
    falls: 'd4',
  },
  {
    name: 'iK1W0, the check gives the knight time to take the queen',
    fen: 'r1b2k2/bp3prp/p6p/8/1P1PNq2/P2B1NnP/6PK/R2QR3 w - - 2 24',
    moves: 'd1d2 g3f1 h2h1 f1d2',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'd2 f1d2 f4h2',
    falls: 'd2',
  },
]);

noMarks('discoveredAttack', [
  {
    name: '1tgGM, the king takes the rook that it attacks since it castled',
    fen: '2bk1r2/p1p3p1/2p2bBp/4p3/8/6B1/PrP2PPP/R3K2R b KQ - 1 16',
    moves: 'c8e6 e1c1 d8e7 c1b2',
    side: 'white',
  },
  {
    name: 'xXiAt, the king covers the knight',
    fen: '2r5/8/k7/1R6/P3P2N/3rnNP1/5K2/8 w - - 3 47',
    moves: 'b5b2 e3d1 f2g2 d1b2',
    side: 'black',
  },
  {
    name: 'r8KYl, a pawn covers the knight',
    fen: 'r3kb1r/4qppp/4pn2/1N2B3/1p1Q4/8/PPP2PbP/2KRR3 b kq - 1 17',
    moves: 'a8c8 b5d6 e7d6 e5d6',
    side: 'white',
  },
  {
    name: 'YJmem, queen for queen',
    fen: '1r5k/1p4p1/3p3p/1P5q/2P1pPnP/6P1/R2N1bK1/1R1Q4 w - - 0 32',
    moves: 'd2e4 g4e3 g2f2 e3d1 b1d1 h5d1',
    side: 'black',
  },
  {
    name: '0d7wl, the check wins no more than a pawn',
    fen: '8/7p/6pK/1p1k4/pB4PP/P1Pb4/5P2/8 w - - 10 45',
    moves: 'h6h7 g6g5 h7h6 g5h4 b4a5 d5c6',
    side: 'black',
  },
  {
    name: '6s0me, the queen goes away',
    fen: '4Q3/1kp1KP2/7q/1p6/8/8/8/8 b - - 14 80',
    moves: 'h6e3 e7d8 e3d4 e8d7',
    side: 'white',
  },
  {
    name: 'mH5ae, the queen covers the bishop, until it is traded',
    fen: 'r2q1rk1/pp2bpp1/3p3p/2pP1b2/2P2B2/3P3P/PP1Q2PN/R4RK1 b - - 2 15',
    moves: 'e7g5 f4g5 d8g5 d2g5 h6g5 f1f5',
    side: 'white',
  },
  {
    name: '1fiLB, the check covers the bishop, but only a pawn falls',
    fen: '8/p7/3k4/3p4/2pP4/PK3p2/1B3b1r/1R3R2 w - - 0 40',
    moves: 'b3c2 f2d4 c2c1 d4e3 c1d1 h2d2',
    side: 'black',
  },
  {
    name: '62Y9C, taking the bishop pays without the check as well',
    fen: '8/5p1p/4b1k1/R4PP1/4K3/4N2r/p7/8 b - - 0 45',
    moves: 'g6g5 f5e6 g5f6 e3d5 f6e6 d5f4',
    side: 'white',
  },
  {
    name: '4jdeO, the bishop could have taken the knight itself',
    fen: '6k1/1p3q2/p2p2p1/2pP2P1/P1Pbp1P1/4Bn2/1P2B1K1/2Q5 b - - 6 31',
    moves: 'f3g5 e3d4 c5d4 c1g5',
    side: 'white',
  },
  {
    name: '9bTGP, both sides take a queen',
    fen: '8/1p2r1k1/3p3p/PR2Pqp1/1Pn5/2b4P/4Q1P1/3R3K b - - 0 41',
    moves: 'c4a3 e5d6 e7e2 b5f5',
    side: 'white',
  },
  {
    name: '0zTcC, the queen gives herself up to stop a mate',
    fen: '2kr4/Q1p1n3/2p3q1/3p3p/6pP/2P1Pb2/PP3P2/RN2K1R1 w Q - 0 21',
    moves: 'b1d2 g6d3 a7a8 c8d7 a8a6 d3a6',
    side: 'black',
  },
  {
    name: 'I3Yav, the queen takes the rook that attacks, and falls instead of the knight',
    fen: '4r1k1/pp3q2/2p1n1pQ/2P5/1Pb1N2P/P4p2/6P1/R3K2R w KQ - 0 28',
    moves: 'g2f3 f7f3 h6g6 e6g7 g6e8 g7e8',
    side: 'black',
  },
  {
    name: 'W5U35 again, the line ends before the queen falls',
    fen: 'r2qk2r/ppp1ppb1/3p2pp/3Pn2P/2PnP3/5P2/PP2BP2/RNBQK2R w KQkq - 0 12',
    moves: 'd1d4 e5f3 e2f3',
    side: 'black',
  },
]);

marks('pin', [
  {
    name: '7QC3z, the queen can only take the bishop',
    fen: '1r3k1r/2qb1pp1/p4n1p/1p1pb1P1/3N3P/2N1QP2/PPP1B3/2KR3R w - - 1 18',
    moves: 'g5f6 e5f4 e3f4 c7f4',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'e3 f4c1',
    falls: 'e3',
  },
  {
    name: 'ZxytZ, the solution ends before the queen falls',
    fen: '4k2r/1p1n1ppp/1q2p3/p6P/3P4/b1rQ1NB1/P1PK1PP1/3R3R w k - 0 19',
    moves: 'd3c3 a3b4',
    side: 'black',
    ply: 2,
    shows: 'b4d2 c3',
    falls: 'c3',
  },
  {
    name: '1LHzP, the line ends before the queen falls',
    fen: '6k1/1r3pp1/3Bb2p/p2p1q2/2p5/P1P4P/3RNPP1/3Q2K1 w - - 0 29',
    moves: 'd1c1 b7b1 d2d1',
    side: 'black',
    ply: 2,
    shows: 'b1g1 c1',
    falls: 'c1',
  },
  {
    name: 'oqK8W, the rook gives itself up, but the queen still cannot get away',
    fen: '1q2r3/pp4k1/2b1pp2/2B1b2Q/2P5/8/P4PP1/3RR2K w - - 1 30',
    moves: 'c5d4 e8h8 e1e5 f6e5',
    side: 'black',
    ply: 2,
    shows: 'h5 h8h1',
    falls: 'h5',
  },
  {
    name: '82D8G, the knight is covered, so a pawn attacks it too',
    fen: 'r1b1k2r/p1ppqppp/2p2n2/8/3QP3/8/PPP2PPP/RNB2RK1 b kq - 0 9',
    moves: 'e7e4 d4e4 f6e4 f1e1 d7d5 f2f3',
    side: 'white',
    ply: 4,
    shows: 'e1e8 e4',
    falls: 'e4',
  },
  {
    name: 'A69xU, not again after the king has stepped out of check',
    fen: '4r1k1/Q4pp1/3p3p/8/8/7P/PPq3P1/3R3K w - - 1 31',
    moves: 'd1d6 c2c1 a7g1 e8e1 d6d8 g8h7 g1e1 c1e1',
    side: 'black',
    ply: 4,
    paysOff: 8,
    shows: 'e1h1 g1',
    falls: 'g1',
  },
  {
    name: 'd0Ytb, the knight steps off the line and gives check as well',
    fen: '2r1r3/p4pk1/1p3qpp/3p4/1P1N1P2/P2Rn2P/1Q4P1/6K1 b - - 1 28',
    moves: 'e3c4 d4f5 g6f5 d3g3 g7f8 b2f6',
    side: 'white',
    ply: 2,
    paysOff: 6,
    shows: 'b2g7 f6',
    falls: 'f6',
  },
  {
    name: 'FIBvI, where the pawn attacks the pinned knight',
    fen: '8/5qk1/5rnp/4Q3/6RP/6P1/6PK/8 b - - 1 40',
    moves: 'f7e6 e5e6 f6e6 h4h5 g7h7 g4g6 e6e5 g3g4',
    side: 'white',
    ply: 4,
    paysOff: 6,
    shows: 'g4g7 g6',
    falls: 'g6',
  },
  {
    name: 'iUi38, the queen cannot take back',
    fen: '2r2rk1/pp1b1ppp/1q2pn2/1N6/2Bn1N2/2P2P2/PP4PP/R2Q1RK1 w - - 0 15',
    moves: 'd1d4 c8c4 d4b6 a7b6',
    side: 'black',
    ply: 2,
    paysOff: 2,
    shows: 'b6g1 d4',
    falls: 'c4',
  },
  {
    name: 'htH6b, the knight cannot take back',
    fen: 'r5k1/2p1qppp/3p1n2/4p3/1P2P3/BQPP1N2/5RPP/rN4K1 w - - 4 18',
    moves: 'b3b2 a8a3 b2a3 a1a3',
    side: 'black',
    ply: 2,
    paysOff: 2,
    shows: 'a1g1 b1',
    falls: 'a3',
  },
  {
    name: '3d53G, the queen can only move along the line',
    fen: '8/8/8/2P3p1/3Q4/1K4k1/PP2rr2/8 w - - 0 43',
    moves: 'c5c6 f2f3 b3c4 f3f4',
    side: 'black',
    ply: 4,
    shows: 'd4 f4c4',
    falls: 'd4',
  },
  {
    name: '4rTOv, the bishop that covers the pinned rook is gone',
    fen: '1k1r4/p1p3pp/B1Rb1p2/6B1/4r3/8/bR4PP/7K b - - 1 23',
    moves: 'e4b4 c6d6 d8d6 b2b4',
    side: 'white',
    ply: 2,
    paysOff: 4,
    shows: 'b2b8 b4',
    falls: 'b4',
  },
  {
    name: '1ccvS, a rook that gives itself up only puts it off',
    fen: '6k1/pp3p2/5Bpb/7p/r1P5/5P1P/5PK1/3R4 b - - 2 27',
    moves: 'a4c4 d1d8 h6f8 f6e7',
    side: 'white',
    ply: 4,
    shows: 'd8g8 f8',
    falls: 'f8',
  },
]);

noMarks('pin', [
  {
    name: '9nEjO, the rook takes the bishop that pins',
    fen: '3r1rk1/1p1b1p1p/p5p1/3BPP2/Pb4Pq/1P1Q4/1B5P/2R3RK w - - 1 26',
    moves: 'c1c4 d7c6 c4c6 b7c6 d5f7 f8f7',
    side: 'black',
  },
  {
    name: 'FGKT9, it is the queen that falls, not the pawn before the king',
    fen: 'r4r1k/2p2pp1/pb1p1q1p/1pnP4/8/P5Q1/1PBB1PPP/R3R1K1 b - - 2 20',
    moves: 'f6b2 d2c3 b2c3 g3c3',
    side: 'white',
  },
  {
    name: '3Rvip, the pinned rook takes the other one',
    fen: '2rr2k1/5pb1/p2Bb1pp/1p2N3/2p5/2P5/PP3PPP/3RR1K1 w - - 6 27',
    moves: 'd6e7 d8d1 e1d1 g7e5',
    side: 'black',
  },
  {
    name: 'QVPYo, the rook has to go back and stop the pawn',
    fen: '8/6R1/1P1p4/3k4/8/pP6/P2KN1pr/8 w - - 0 42',
    moves: 'g7g2 h2g2 b6b7 g2g8',
    side: 'black',
  },
  {
    name: '0DxKA, the pinned pawn cannot take back, but only a pawn falls',
    fen: '6k1/4rp2/R5p1/P1pBn3/1P6/2P4p/2K5/8 b - - 0 33',
    moves: 'e5g4 a6g6 g8h7 g6g4',
    side: 'white',
  },
  {
    name: '33ppA, the rook would fall for the bishop anyway',
    fen: '5k2/pp3pp1/2p5/8/4R3/2P4b/PP4RQ/5q1K w - - 3 29',
    moves: 'h2g1 h3g2 h1h2 f1g1 h2g1 g2e4',
    side: 'black',
  },
  {
    name: '6j9CY, the pinned rook takes back, and all are traded on that square',
    fen: '3rr3/ppq2pk1/6B1/n2R2Pp/7Q/2P5/PP4PP/2KR4 b - - 0 27',
    moves: 'f7g6 h4d4 g7g8 d5d8 e8d8 d4d8 c7d8 d1d8',
    side: 'white',
  },
  {
    name: '2mWbF, the pinned bishop falls, but it cost a rook to get there',
    fen: '5k2/p2b1p2/3b4/2p4p/3p2rP/1P1B2NK/P1P2PP1/3R4 w - - 3 33',
    moves: 'd3f5 g4g3 f2g3 d7f5',
    side: 'black',
  },
]);

marks('fork', [
  {
    name: 'MxNim, a knight attacks king and rook',
    fen: '8/2p3k1/3p2p1/3Pp2p/1rPnP3/4K1P1/1R4P1/8 w - - 0 40',
    moves: 'b2b4 d4c2 e3f3 c2b4',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'b4 c2b4 c2e3',
    falls: 'b4',
  },
  {
    name: 'jATUl, a queen attacks king and rook',
    fen: '3r2k1/3r2p1/p1p1b3/1p1pQp2/1P2pP1P/2P1Pq1B/P2R1K1P/6R1 w - - 3 30',
    moves: 'f2e1 f3e3 e1d1 e3g1',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'e3e1 e3g1 g1',
    falls: 'g1',
  },
  {
    name: '2BqV8, of the three pieces it attacks it shows the one that falls',
    fen: '8/p7/3k4/1pN5/2nP4/2P5/r3K1R1/3R4 w - - 10 53',
    moves: 'e2f1 c4e3 f1g1 a2g2',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'e3f1 e3g2 g2',
    falls: 'g2',
  },
  {
    name: 'y0Utw, a knight attacks king and queen',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2 e2g3',
    side: 'black',
    ply: 2,
    paysOff: 4,
    shows: 'e2g1 e2g3 g3',
    falls: 'g3',
  },
  {
    name: '4UEzl, a check in between helps neither the rook nor the knight',
    fen: 'rnbqk2r/ppp2ppp/3Bpn2/3p4/3P4/6Q1/PPP1PPPP/RN2KBNR b KQkq - 0 5',
    moves: 'd8d6 g3g7 d6b4 b1d2 h8g8 g7f6',
    side: 'white',
    ply: 2,
    paysOff: 6,
    shows: 'f6 g7f6 g7h8',
    falls: 'f6',
  },
  {
    name: 'okq8N, the bishop takes the pawn that attacks it, and falls',
    fen: 'r5k1/pp3pp1/4b1rp/2p5/3p1P2/7P/PPPB2P1/4RRK1 b - - 0 23',
    moves: 'g8f8 f4f5 e6f5 f1f5',
    side: 'white',
    ply: 2,
    paysOff: 4,
    shows: 'e6 f5e6 f5g6',
    falls: 'e6',
  },
  {
    name: 'UTdlB, both queens go in the meantime',
    fen: 'r3rk2/1pp4p/1n1p1ppP/p2P1q2/PnPQ4/2N1R3/1P2BPP1/5K1R w - - 0 23',
    moves: 'c3e4 b4c2 d4f6 f5f6 e4f6 c2e3',
    side: 'black',
    ply: 2,
    paysOff: 6,
    shows: 'c2d4 c2e3 e3',
    falls: 'e3',
  },
  {
    name: '1ZI7e, the rook gives itself up with a check, so it falls all the same',
    fen: '1r1r2k1/p4ppp/4p3/Q1Pq4/3PN3/5PP1/P2R1K1P/8 b - - 2 27',
    moves: 'b8b1 e4c3 b1f1 f2f1',
    side: 'white',
    ply: 2,
    paysOff: 4,
    shows: 'b1 c3b1 c3d5',
    falls: 'b1',
  },
]);

noMarks('fork', [
  {
    name: '2L5lG, queen for queen',
    fen: '8/4k1QK/8/2p3P1/8/8/8/5q2 b - - 1 52',
    moves: 'e7d6 g7f6 f1f6 g5f6',
    side: 'white',
  },
  {
    name: 'tFp5K, queen for queen, on another square',
    fen: 'r1q5/1b1pbpk1/pBn1pNp1/4P1P1/4BP1r/1N3Q1p/PPP4P/3R3K w - - 2 25',
    moves: 'd1d7 c6e5 e4b7 e5f3 b7c8 a8c8',
    side: 'black',
  },
  {
    name: '0OzKj, the king covers the bishop',
    fen: '7r/6R1/1pkp4/p4N2/7P/2P5/bKP5/8 b - - 3 34',
    moves: 'a2e6 f5d4 c6d5 g7g5',
    side: 'white',
  },
  {
    name: '0b7QT, the king takes the bishop that attacks it',
    fen: '8/r7/Pk6/R7/2bp1p2/3BpP2/4K1P1/8 w - - 3 43',
    moves: 'a5f5 c4d3 e2d3 a7e7 a6a7 b6a7 f5a5 a7b6',
    side: 'black',
  },
  {
    name: '7YSas, the other target is only a pawn',
    fen: '1r6/3P4/8/4k3/8/1pR5/1Kp5/8 b - - 0 53',
    moves: 'e5e6 c3c8 e6d7 c8b8',
    side: 'white',
  },
  {
    name: '6kPKK, the rook attacks only the queen',
    fen: '8/5kpQ/5pr1/8/4K3/8/8/8 w - - 17 59',
    moves: 'e4f5 g6h6 h7h6 g7h6',
    side: 'black',
  },
  {
    name: '8BNQc, it is the queen that falls in the end, not the knight',
    fen: '2k4r/pp6/8/3pq3/6P1/1P1Q4/P5B1/1K4N1 w - - 0 32',
    moves: 'g2d5 e5e1 b1b2 h8h2 d3c2 h2c2',
    side: 'black',
  },
  {
    name: '8LanR, the rook takes the queen that attacks it',
    fen: '6r1/8/3P4/5k2/2PK4/8/6p1/4R3 w - - 0 65',
    moves: 'd6d7 g2g1q e1g1 g8g1 c4c5 g1d1',
    side: 'black',
  },
  {
    name: '0H27F, the rook takes the queen, and a pawn becomes the next one',
    fen: '3r2k1/5ppp/p3p3/8/4N3/8/QP1p1qPP/2R4K w - - 0 37',
    moves: 'c1d1 f2e1 d1e1 d2e1q',
    side: 'black',
  },
  {
    name: 'AguDE, queen for queen, and a rook falls',
    fen: '6k1/ppp5/1b5p/3Prqp1/8/2N4P/PP1Q1PP1/5RK1 w - - 0 23',
    moves: 'f1e1 f5f2 d2f2 e5e1 g1h2 b6f2',
    side: 'black',
  },
  {
    name: '5tRiJ, both sides take a queen',
    fen: 'r2q1rk1/ppp1bpp1/2np1B1p/4p3/4P1b1/2NP1NP1/PPP2PBP/R2Q1RK1 b - - 0 9',
    moves: 'g4f3 f6e7 f3d1 e7d8',
    side: 'white',
  },
  {
    name: 'v6Ixz, takes a knight and trades everything behind it',
    fen: '6k1/4r2p/6pb/p5q1/3P1NP1/1PP1pQK1/P7/4R3 w - - 2 33',
    moves: 'e1e3 g5f4 f3f4 e7e3 f4e3 h6e3',
    side: 'black',
  },
  {
    name: 'y0Utw again, the line ends before the queen falls',
    fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
    moves: 'a5c6 f4e2 g1h2',
    side: 'black',
  },
  {
    name: 'rM1fj, the rook could be taken, but that would only be a draw',
    fen: '2r4r/p3kp2/1pQbpq1p/2pP2p1/4P3/2N2N2/P4PPP/R3K2R w KQ - 4 18',
    moves: 'e4e5 d6e5 d5d6 e7d8 c6b7 e5c3',
    side: 'black',
  },
  {
    name: '8gmGL, the rook takes the pawn that attacks, and falls',
    fen: '1k5r/8/1p2ppQ1/1R6/P1p2PK1/6P1/5qB1/8 w - - 2 34',
    moves: 'g6e4 f6f5 b5f5 e6f5',
    side: 'black',
  },
  {
    name: '72YHP, the queen has to take the knight, and falls instead of the rook',
    fen: 'r1bk3r/2pp1Qpp/pb6/1p2P3/4n2q/1B6/PPP2PPP/RNB2RK1 w - - 1 12',
    moves: 'f7g7 b6f2 g1h1 e4g3 g7g3 f2g3 c1g5 h4g5',
    side: 'black',
  },
  {
    name: '4XGuz, the king can take the bishop that attacks',
    fen: 'r1bq1rk1/ppp2pbp/2n1p1pB/3n4/4N3/1B5N/PPPQ1PPP/R4RK1 b - - 9 14',
    moves: 'c6d4 h6g7 d4f3 g2f3',
    side: 'white',
  },
  {
    name: '0jlLd, the rook can take the one that attacks it, but has to cover the queen',
    fen: '6k1/6pp/pnpq4/4r3/3p1N2/P5P1/1P1Q1P1P/3R2K1 w - - 0 29',
    moves: 'd2d4 e5e1 g1g2 e1d1',
    side: 'black',
  },
  {
    name: 'uV2eg, the queen goes on to threaten mate, the bishop only puts it off',
    fen: '2k1B3/1pp5/1p1p1p2/6q1/8/5PPb/PP5P/R2Q2K1 w - - 1 24',
    moves: 'a1c1 g5e3 g1h1 e3f2 e8d7 c8d7',
    side: 'black',
  },
  {
    name: '5tzjh, the rook that attacks is traded, and the knight falls after it',
    fen: '3r2k1/1b4p1/p3pp1p/1p6/5B2/PPP1nP2/2B2RPP/6K1 b - - 1 25',
    moves: 'e3d1 f2d2 d8d2 f4d2 d1c3 d2c3',
    side: 'white',
  },
]);

test('moves count from the start of the line, wherever one asks', () => {
  const y0Utw = '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31';
  const start = play(y0Utw, 'a5c6 f4e2 g1h2 e2g3').first();
  expect(motifs(start.forward(), 'black')).toMatchObject([{ kind: 'fork', ply: 2 }]);
});
