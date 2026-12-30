import { describe, expect, test } from 'vitest';
import { drawn } from '../board/marks.test-support';
import type { Score } from '../engine/engine';
import de from '../i18n/de/why';
import { butLast, lineOf, says, twoReplies, why, type Example } from './blunders.test-support';
import { readFinding } from './cases.test-support';
import { play } from './play.test-support';
import { sentence } from './sentence';
import { lostToMotif } from './their-motifs';

/** The knight takes a pawn, and from there it attacks the queen and the rook. */
const fork: Example = {
  fen: 'rnbqkb1r/pp2pppp/3p1n2/2p5/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 4',
  last: 'f3g5',
  move: 'b8c6',
  looks: [
    {
      before: { cp: 49, moves: 'e7e6 d2d3 d6d5 e4d5 e6d5 c4b5 b8c6 e1g1 f8e7 b5c6 b7c6 f1e1' },
      after: { cp: 602, moves: 'g5f7 d8c7 f7h8 d6d5 e4d5 c7e5 e1f1 f6d5 b1c3 c8e6 d1e1 d5e3' },
    },
    {
      before: { cp: 49, moves: 'e7e6 d2d3 d6d5 e4d5 e6d5 c4b5 b8d7 e1g1 f8e7 d3d4 a7a6 b5e2' },
      after: { cp: 618, moves: 'g5f7 d8b6 f7h8 g7g6 d2d3 c6e5 b1a3 f8g7 e1g1 g7h8 c2c3 c8d7' },
    },
  ],
};

interface Said {
  /** The name of the game at Lichess, with the number of moves before the blunder. */
  name: string;
  example: Example;
  lost: string;
  /** What the board shows next to that. */
  marks: string[];
}

// The sentences were written by hand while looking at the board.
test.each<Said>([
  {
    name: 'OW5LsWUy#8, the knight takes a pawn and attacks the queen and the rook',
    example: fork,
    lost: 'Gabel: Der gegnerische Springer greift Dame und Turm an.',
    marks: ['red f7d8', 'red f7h8', 'circle h8'],
  },
  {
    name: '5BwkqjEo#61, the knight gives check and attacks the queen',
    example: {
      fen: '2R2nk1/5pp1/3P1q1p/p3n3/1p2Q3/1B2PP2/5P1P/6K1 b - - 4 30',
      last: 'e5f3',
      move: 'g1f1',
      looks: [
        {
          before: { cp: 526, moves: 'g1g2 f3h4 g2f1 f6d6 e4h4 a5a4 b3c4 d6d1 f1g2 b4b3 h4e4 d1d7' },
          after: {
            cp: 891,
            moves: 'f3d2 f1e2 d2e4 d6d7 f6f2 e2d3 f2d2 d3e4 d2d7 c8a8 d7e7 e4d4 e7f6',
          },
        },
        {
          before: { cp: 548, moves: 'g1g2 f3h4 g2f1 f6d6 e4h4 d6d3 f1g2 d3g6 h4g3 g6f5 g3b8 f5g6' },
          after: {
            cp: 967,
            moves: 'f3d2 f1e2 d2e4 d6d7 f6f2 e2d3 f2d2 d3e4 d2d7 c8a8 d7c6 b3d5 c6c2',
          },
        },
      ],
    },
    lost: 'Gabel: Der gegnerische Springer greift König und Dame an.',
    marks: ['red d2f1', 'red d2e4', 'circle e4'],
  },
  {
    name: 'LWPZ7ls7#59, the knight takes a pawn and attacks both rooks',
    example: {
      fen: 'k4rr1/pp5p/1n1R2p1/4B3/8/4P3/PPP4P/2KR4 b - - 6 29',
      last: 'b6c4',
      move: 'd6d5',
      looks: [
        {
          before: { cp: 74, moves: 'e5g7 f8c8 d6d7 c4e3 d1d2 g8e8 b2b3 e3f5 c1b2 f5g7 d7g7 c8d8' },
          after: { cp: 499, moves: 'c4e3 e5c7 e3d1 c1d1 h7h5 a2a4 f8f7 c7g3 f7f5 d5d7 g6g5 b2b4' },
        },
        {
          before: { cp: 62, moves: 'e5g7 f8c8 d6d7 c4e3 d1d2 g8e8 b2b3 e3f5 g7f6 h7h6 a2a4 a8b8' },
          after: { cp: 501, moves: 'c4e3 e5c7 e3d1 c1d1 f8f7 c7g3 b7b6 a2a4 h7h5 d1d2 g6g5 g3e5' },
        },
      ],
    },
    lost: 'Gabel: Der gegnerische Springer greift zwei deiner Figuren an.',
    marks: ['red e3d1', 'red e3d5', 'circle d1'],
  },
  {
    name: '4D5hJJG1#42, the rook gives check, and the other one stands behind the king',
    example: {
      fen: '2k4r/1pp2ppp/8/1P5n/2P5/1P2PPK1/3r3P/R6R w - - 3 21',
      last: 'g3g4',
      move: 'g7g6',
      looks: [
        {
          before: { cp: 454, moves: 'h5f6 g4f4 c8d7 h1d1 d2d1 a1d1 d7e7 d1a1 f6d7 b3b4 c7c5 b5c6' },
          after: { cp: 336, moves: 'a1a8 c8d7 a8h8 d7e7 h8c8 e7d7 c8b8 b7b6 g4h3 d7e6 b8h8 h5f6' },
        },
        {
          before: { cp: 452, moves: 'h5f6 g4g3 c8d7 h1d1 d2d1 a1d1 d7e7 d1a1 f6d7 e3e4 h8b8 g3g4' },
          after: { cp: 328, moves: 'a1a8 c8d7 a8h8 d7e6 g4h3 d2d3 h1f1 h5g7 h8h7 g7f5 e3e4 f5d4' },
        },
      ],
    },
    lost: 'Spieß: Weicht dein König, fällt dein Turm dahinter.',
    marks: ['red a8h8', 'circle h8'],
  },
  {
    name: 'dpybbm0m#13, the bishop attacks the queen in front of her king',
    example: {
      fen: 'r1b1kbnr/pppp1ppp/5q2/4P3/3Q4/8/PPP2PPP/RNB1KB1R b KQkq - 0 6',
      last: 'f6b6',
      move: 'd4c3',
      looks: [
        {
          before: { cp: 43, moves: 'd4b6 a7b6 b1c3 f7f6 f2f4 c7c6 c1e3 f6e5 f4e5 a8a5 e3f4 g8e7' },
          after: { cp: 534, moves: 'f8b4 f1d3 b4c3 b1c3 g8e7 c1e3 b6b2 e1d2 b2b4 a1b1 b4g4 f2f3' },
        },
        {
          before: { cp: 47, moves: 'd4b6 a7b6 b1c3 c7c6 c1e3 f7f6 f2f4 f6e5 f4e5 a8a5 e3f4 g8e7' },
          after: { cp: 534, moves: 'f8b4 f1d3 b4c3 b1c3 g8e7 c1e3 b6b2 e1d2 b2b4 a1b1 b4g4 f2f3' },
        },
      ],
    },
    lost: 'Fesselung: Deine Dame muss vor ihrem König bleiben.',
    marks: ['red b4e1', 'circle c3'],
  },
  {
    name: 'ixtDY4ab#51, the queen takes the other one, and a rook looks at the king behind the pawn',
    example: {
      fen: '1k3rr1/pp6/3R4/8/2P5/1P3B1Q/q4PPP/3R2K1 b - - 1 25',
      last: 'a2b3',
      move: 'f3b7',
      looks: [
        {
          before: { cp: 954, moves: 'd6d3 b3b6 d3d7 f8f3 h3f3 a7a5 c4c5 b6b5 g2g3 g8c8 c5c6 b5c6' },
          after: { cp: 0, moves: 'b3h3 d1b1 h3c3 b7e4 b8c8 d6c6 c8d7 b1b7 d7d8 b7b8 d8d7' },
        },
        {
          before: { cp: 972, moves: 'd6d3 b3b6 d3d7 f8f3 h3f3 g8c8 g2g3 a7a5 c4c5 b6b5 f3d5 b5c6' },
          after: { cp: 0, moves: 'b3h3 d1b1 h3a3 b7d5 b8c7 d6c6 c7d8 b1b8 d8e7 b8b7 e7d8' },
        },
      ],
    },
    lost: 'Fesselung: Dein Bauer darf nicht zurückschlagen.',
    marks: ['red g8g1', 'circle g2'],
  },
  {
    name: 'MJtxgs3i#35, the bishop takes a pawn with check, and the rook attacks the queen',
    example: {
      fen: '1n3rk1/p1p2ppp/3b4/3Q4/4P3/8/Pq1BBPPP/R4RK1 b - - 1 17',
      last: 'f8d8',
      move: 'd5d3',
      looks: [
        {
          before: { cp: 791, moves: 'a1b1 b2e5 d5e5 d6e5 f1d1 b8d7 d2a5 g8f8 g2g3 f7f6 f2f4' },
          after: { cp: 47, moves: 'd6h2 g1h2 d8d3 e2d3 b2d2 h2g1 g7g6 d3b5 g8g7 a1b1 h7h5 e4e5' },
        },
        {
          before: { cp: 759, moves: 'a1b1 b2e5 d5e5 d6e5 d2e3 b8d7 f2f4 e5d6 f1d1 f7f6 e2g4 g8f7' },
          after: { cp: 21, moves: 'd6h2 g1h2 d8d3 e2d3 b2d2 a1d1 d2g5 h2g1 g7g6 e4e5 b8c6 d3e4' },
        },
      ],
    },
    lost: 'Abzug: Der Gegner öffnet den Weg zu deiner Dame.',
    marks: ['red d8d3', 'circle d3'],
  },
  {
    name: '58UjHC2v#72, a pawn is one step away from the last rank',
    example: {
      fen: 'k7/p7/p6p/2p2P2/2r5/5RKP/P7/8 w - - 0 36',
      last: 'f5f6',
      move: 'c4e4',
      looks: [
        {
          before: {
            cp: -908,
            moves: 'c4d4 f6f7 d4d8 f7f8r d8f8 f3f8 a8b7 f8f6 c5c4 g3f4 h6h5 f4e3',
          },
          after: { mate: 9, moves: 'f6f7 a8b7 f7f8q b7b6 f8d6 b6b5 d6d7 b5a5 d7c6 e4g4 h3g4 a5b4' },
        },
        {
          before: {
            cp: -890,
            moves: 'c4d4 f6f7 d4d8 f7f8q d8f8 f3f8 a8b7 f8f6 h6h5 g3f3 b7c7 f6a6',
          },
          after: { mate: 9, moves: 'f6f7 a8b7 f7f8q b7b6 f8d6 b6b5 d6d7 b5a5 d7c6 e4g4 h3g4 a5b4' },
        },
      ],
    },
    lost: 'Freibauer: Der gegnerische Bauer wird zur Dame.',
    marks: ['red f7f8', 'circle f8'],
  },
  {
    name: 'OSiH6HCl#45, the pawn attacks the knight, and the bishop behind it gives check',
    example: {
      fen: '2nr1rk1/ppq2pp1/3b1n1p/2p1pP2/2P5/1P3NPP/PB2QPBK/3RR3 b - - 0 22',
      last: 'c8e7',
      move: 'g3g4',
      looks: [
        {
          before: {
            cp: 237,
            moves:
              'b2e5 d6e5 e2e5 c7e5 f3e5 d8d1 e1d1 f8e8 g2b7 e7f5 e5d3 e8e2 h2g1 e2a2 d3c5 a2b2 d1d3',
          },
          after: { cp: 419, moves: 'e5e4 h2g1 e4f3 e2f3 d6h2 g1f1 d8d1 f3d1 f8d8 d1e2 g8f8 b2c3' },
        },
        {
          before: {
            cp: 252,
            moves:
              'b2e5 d6e5 e2e5 c7e5 f3e5 e7f5 g2b7 f8e8 e5d7 e8e1 d7f6 g7f6 d1d8 g8g7 d8d5 e1e5 h2g2',
          },
          after: { cp: 425, moves: 'e5e4 h2g1 e4f3 e2f3 d6h2 g1f1 d8d1 f3d1 f8d8 d1e2 g8f8 b2c1' },
        },
      ],
    },
    lost: 'Abzug: Der gegnerische Läufer gibt Schach, so fällt dein Springer.',
    marks: ['red d6h2', 'red e4f3', 'circle f3'],
  },
  {
    name: 'PkSVjnY4#16, the knight gives check and attacks the queen, which cannot leave either',
    example: {
      fen: 'r1b3nr/pppp1k1p/2n2qp1/2Q5/3pP3/5N2/PPP2PPP/RNB1K2R w KQ - 3 8',
      last: 'c5d5',
      move: 'f6e6',
      looks: [
        {
          before: {
            cp: -181,
            moves: 'f7e8 e1g1 g8e7 d5b3 d7d6 c2c3 d4d3 b3b5 f6g7 b1a3 g6g5 b5d3',
          },
          after: { cp: 702, moves: 'f3g5 f7g7 g5e6 d7e6 d5b3 e6e5 f2f3 a7a5 e1g1 g8f6 c1g5 f6h5' },
        },
        {
          before: {
            cp: -216,
            moves: 'f7e8 e1g1 d7d6 d5b3 f6g7 c2c3 d4d3 f3e1 a7a5 e1d3 a5a4 b3c2',
          },
          after: { cp: 705, moves: 'f3g5 f7g7 g5e6 d7e6 d5b3 e6e5 f2f3 a7a5 b1a3 a5a4 b3b5 c8e6' },
        },
      ],
    },
    lost: 'Gabel: Der gegnerische Springer greift König und Dame an.',
    marks: ['red g5f7', 'red g5e6', 'circle e6'],
  },
  {
    name: 'lDFe9hQm#59, the rook cannot leave, and the pawns that are exchanged later do not count',
    example: {
      fen: '3r2k1/2p2p1p/p2p2p1/1p1Pb3/nPq5/2P1R1P1/P1Q2PB1/1N4K1 b - - 7 29',
      last: 'h7h5',
      move: 'f2f4',
      looks: [
        {
          before: {
            cp: 227,
            moves:
              'g2f3 a4c3 b1c3 h5h4 g3h4 c4h4 c3e4 d8d7 f3g2 d7e7 g1f1 f7f5 e4d2 h4b4 d2f3 g8f7 a2a3',
          },
          after: {
            cp: 539,
            moves:
              'e5d4 c2d2 d4e3 d2e3 d8f8 f4f5 c4g4 f5g6 g4g6 b1d2 a4b6 d2e4 b6d7 e4g5 d7f6 g2e4 f6e4',
          },
        },
        {
          before: {
            cp: 224,
            moves:
              'g2f3 a4c3 b1c3 h5h4 g3h4 c4h4 c3e4 d8d7 f3g2 d7e7 g1f1 f7f5 e4d2 h4b4 d2f3 g8f8 c2c6',
          },
          after: {
            cp: 549,
            moves:
              'e5d4 c2d2 d4e3 d2e3 d8f8 f4f5 c4g4 f5g6 g4g6 b1d2 a4b6 d2e4 b6d7 e4g5 d7f6 g2e4 f6e4',
          },
        },
      ],
    },
    lost: 'Fesselung: Dein Turm muss vor seinem König bleiben.',
    marks: ['red d4g1', 'circle e3'],
  },
  {
    name: 'zwpUwdbt#75, the pawn takes the rook and becomes a queen',
    example: {
      fen: 'n7/7p/6k1/1BK3p1/3P4/6N1/pr3PPP/7R b - - 1 37',
      last: 'b2b1',
      move: 'h1b1',
      looks: [
        {
          before: {
            cp: 736,
            moves: 'b5d3 g6f6 g3e4 f6e7 h1b1 a2b1r d3b1 a8c7 d4d5 c7a6 c5d4 g5g4',
          },
          after: { cp: 571, moves: 'a2b1q c5c4 b1c2 c4b4 g5g4 b5a4 c2b2 a4b3 g6g7 g3f5 g7h8 f5h6' },
        },
        {
          before: {
            cp: 750,
            moves: 'b5d3 g6f6 h1b1 a2b1b d3b1 a8c7 g3e4 f6e6 e4g5 e6e7 d4d5 e7f6',
          },
          after: { cp: 591, moves: 'a2b1q b5e2 b1c1 c5b4 c1b2 b4c4 g6g7 e2d1 g7h8 g3e4 a8b6 c4c5' },
        },
      ],
    },
    lost: 'Freibauer: Der gegnerische Bauer wird zur Dame.',
    marks: ['circle b1'],
  },
])('$name', async ({ example, lost, marks }) => {
  expect((await says(example)).lost).toBe(lost);
  expect(drawn((await why(example))!.lost!.marks)).toEqual(marks);
});

test.each<Pick<Said, 'name' | 'example'>>([
  {
    name: 'TtQklveo#32, the queen attacks the king and a rook, but it is mate in four moves',
    example: {
      fen: '2r1k2r/2Bn1ppp/p1B1p1b1/2bN2q1/6P1/4P2P/PPP2P2/R2QK2R w KQk - 3 16',
      last: 'd5f6',
      move: 'g5f6',
      looks: [
        {
          before: {
            cp: -648,
            moves: 'e8e7 d1d7 e7f6 e1c1 h7h6 d1d2 c8c7 d7c7 g5e5 c7e5 f6e5 h1d1',
          },
          after: { mate: 4, moves: 'd1d7 e8f8 d7c8 f8e7 c8d7 e7f8 d7e8' },
        },
      ],
    },
  },
  {
    name: 'agLCfK0g#54, the queen attacks the king and a knight, but it also takes a bishop',
    example: {
      fen: 'r7/pppkq3/2n2r2/5P2/2NbP1Q1/3P4/P5PP/5R1K w - - 1 27',
      last: 'e4e5',
      move: 'c6e5',
      looks: [
        {
          before: { cp: 674, moves: 'd4e5 f1e1 a8e8 c4e5 c6e5 g4a4 d7c8 h2h3 e7d7 a4a7 f6a6 a7e3' },
          after: { cp: 337, moves: 'g4d4 d7c8 c4e5 e7d8 d4e3 d8d5 e3e4 d5e4 d3e4 c8d8 g2g4 d8e7' },
        },
      ],
    },
  },
  {
    name: 'eplqoLbD#66, the knight attacks both rooks, but takes one only two moves later',
    example: {
      fen: '5r2/5k1p/1rN2p2/p1p1pR1p/Bb2P3/1P1P3P/4K1P1/8 w - - 8 33',
      last: 'c6e5',
      move: 'f7e6',
      looks: [
        {
          before: {
            cp: -160,
            moves: 'f7g7 e5d7 b6b8 f5h5 f8c8 d7b8 c8b8 h5d5 b8c8 a4b5 b4c3 e2f3',
          },
          after: { cp: 393, moves: 'e5d7 b6b8 f5h5 h7h6 e2f3 f8d8 d7b8 d8b8 h5h6 b4c3 h6h7 c3e1' },
        },
      ],
    },
  },
  {
    name: 'xjAdwLGH#50, the rook behind the queen falls, but the bishop that takes it does so, too',
    example: {
      fen: 'r4rk1/4q1pp/p3b1p1/1p1pP3/1P6/3Q4/PBP3PP/R3R1K1 w - - 0 25',
      last: 'a2a4',
      move: 'e7b4',
      looks: [
        {
          before: {
            cp: 6,
            moves: 'f8c8 b2d4 e7b4 e1b1 b4e7 a4b5 a6b5 d3b5 a8a1 b1a1 e7e8 b5b7 g6g5 a1a7',
          },
          after: {
            cp: 232,
            moves: 'b2a3 b4f4 a3f8 a8f8 a4b5 a6b5 c2c3 f4f2 g1h1 f8b8 h2h3 f2h4 e1f1 h4g5',
          },
        },
      ],
    },
  },
  {
    name: '1WeuqEXw#93, the rook behind the king falls, but a mate follows soon',
    example: {
      fen: '8/8/8/8/4kp2/7R/3K4/r7 b - - 3 46',
      last: 'a1a4',
      move: 'd2c3',
      looks: [
        {
          before: { cp: 0, moves: 'd2e1 a4a1 e1f2 a1a2 f2g1 e4f5 h3f3 a2a1 g1f2 f5g4 f3b3 a1a6' },
          after: { mate: 8, moves: 'a4a3 c3c4 a3h3 c4c5 f4f3 c5d6 f3f2 d6c6 f2f1q c6b6 f1c1 b6b7' },
        },
      ],
    },
  },
  {
    name: 'Oq7ZPIyP#68, the knight stands before its king and falls, but it gets two pawns',
    example: {
      fen: '2k2r2/7p/1p2p1p1/pn1pP3/3P4/2P2r1P/5P2/R1R2NK1 w - - 4 34',
      last: 'f1g3',
      move: 'b5c3',
      looks: [
        {
          before: { cp: 494, moves: 'c8b7 g3e2 f3f2 c1c2 f8f3 c3c4 d5c4 d4d5 e6d5 e5e6 f3f6 e6e7' },
          after: { cp: 0, moves: 'g3e2 c8b7 e2c3 f3f2 a1b1 f2d2 c3a4 f8f2 b1b6 b7a7 c1c7 a7a8' },
        },
      ],
    },
  },
  {
    name: 'cECtxs73#17, the pawn cannot take back, but the king has just taken a bishop',
    example: {
      fen: 'r1bqk2r/ppp2ppp/2n1pn2/4N3/1bBP4/4P3/PPPB2PP/RN1QK2R b KQkq - 0 8',
      last: 'b4d2',
      move: 'e1d2',
      looks: [
        {
          before: { cp: 29, moves: 'b1d2 c6e5 d4e5 f6d5 d1g4 d5e3 g4g7 h8f8 c4d3 d8d4 d2e4 c8d7' },
          after: { cp: 662, moves: 'c6e5 c4e2 e5c6 b1c3 e8g8 d2e1 f6d5 e2d3 f7f5 c3d5 d8d5 d1f3' },
        },
      ],
    },
  },
  {
    name: '0qoZAsUr#9, the knight opens the way to the other one, but falls itself',
    example: {
      fen: 'rnbqkb1r/ppp2ppp/3p1n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 1 4',
      last: 'd6d5',
      move: 'c4d5',
      looks: [
        {
          before: { cp: -23, moves: 'e4d5 h7h6 g5f3 e5e4 f3d4 c8g4 f2f3 f8c5 f3g4 c5d4 d2d3 d8e7' },
          after: { cp: 452, moves: 'f6d5 g5f7 e8f7 e4d5 f8d6 d1h5 f7g8 c2c4 b8d7 d2d3 d7f6 h5e2' },
        },
      ],
    },
  },
  {
    name: 'KYrPVBNV#35, the check wins a bishop, but the rook has just taken a knight',
    example: {
      fen: 'r7/p2p1kpp/bp6/4n3/8/P2P4/1BPNK1PP/R6n b - - 3 17',
      last: 'a8e8',
      move: 'a1h1',
      looks: [
        {
          before: {
            cp: -311,
            moves: 'a1f1 f7g8 e2d1 a6d3 f1h1 e5g4 b2d4 d3g6 d2b3 e8c8 c2c3 g4e3',
          },
          after: { cp: 606, moves: 'e5d3 e2f3 d3b2 f3g3 b2a4 h1b1 e8e2 b1b4 a4c5 b4f4 f7g8' },
        },
      ],
    },
  },
  {
    name: 'nI0VC9T6#75, the pawn becomes a queen, but after the best move as well',
    example: {
      fen: '2k4R/p1p5/5K2/r7/7P/1p4P1/8/8 b - - 1 37',
      last: 'c8b7',
      move: 'h4h5',
      looks: [
        {
          before: {
            cp: -949,
            moves: 'g3g4 b3b2 f6g7 b2b1q h8f8 b1b2 g7g8 b2b6 f8f5 b6e6 g8h8 a5f5',
          },
          after: {
            cp: 1006,
            moves: 'b3b2 g3g4 b2b1q h8g8 b1e4 g8g6 a5d5 f6f7 d5d8 g6e6 d8d7 f7f8',
          },
        },
      ],
    },
  },
  {
    name: 'VGeKhrRU#14, the knight falls, but it could have left',
    example: {
      fen: 'r1bqkb1r/2pp1ppp/p1p5/4p3/4n3/5N2/PPPP1PPP/RNBQ1RK1 w kq - 0 7',
      last: 'f3e5',
      move: 'f8d6',
      looks: [
        {
          before: { cp: -40, moves: 'f8e7 f1e1 e4g5 f2f4 g5e6 d2d4 e8g8 f4f5 f7f6 e5g4 e6g5 d1e2' },
          after: { cp: 473, moves: 'f1e1 e8g8 e1e4 f8e8 d1e1 f7f5 e4e2 c8b7 f2f4 d6c5 g1h1 g7g5' },
        },
      ],
    },
  },
  {
    name: 'PTfQzQov#29, the bishop cannot get away, but the pawn attacks the knight as well',
    example: {
      fen: 'r4rk1/p1p1qp1p/1p3np1/nB1pB1N1/P2P4/P3P3/5PPP/1Q3RK1 b - - 1 14',
      last: 'f6g4',
      move: 'f2f4',
      looks: [
        {
          before: {
            cp: -205,
            moves: 'e5f4 c7c6 b5e2 g4f6 h2h4 c6c5 d4c5 b6c5 b1b5 a5c4 e2c4 d5c4',
          },
          after: { cp: 493, moves: 'f7f6 b5e2 g4e5 g5h7 g8h7 d4e5 f6e5 f1f3 f8f6 g2g4 a8h8 g4g5' },
        },
      ],
    },
  },
  {
    name: 'Hw770nZa#8, the knight attacks the rook, but only its capture opens the way to it',
    example: {
      fen: 'rnbqkbnr/pp1p2pp/2p2p2/4p3/4P2N/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4',
      last: 'd1h5',
      move: 'g7g6',
      looks: [
        {
          before: {
            cp: -184,
            moves: 'e8e7 h4g6 h7g6 h5h8 e7f7 f1e2 d7d5 h8h4 f8e7 h4g3 b8d7 e4d5',
          },
          after: { cp: 554, moves: 'h4g6 h7g6 h5h8 g8h6 h8h7 h6f7 h7g6 d7d5 f1e2 c8e6 e2g4 d8d7' },
        },
      ],
    },
  },
  {
    name: 'FVm411Mz#12, the queen cannot get away, but the player takes the other one',
    example: {
      fen: 'rnb1kb1r/pp1ppppp/5n2/q7/3Q1B2/1P2P3/P1P2PPP/RN2KBNR w KQkq - 1 6',
      last: 'd4c3',
      move: 'a5d8',
      looks: [
        {
          before: { cp: 7, moves: 'a5c3 b1c3 d7d6 e3e4 g7g6 c3b5 b8a6 e1c1 f8g7 f2f3 e8g8 f4e3' },
          after: { cp: 255, moves: 'f4c7 f6d5 c7d8 d5c3 d8e7 f8e7 b1c3 b8c6 c3d5 e7d8 e1c1 h7h5' },
        },
      ],
    },
  },
  {
    name: '2FbyPmpx#47, the knight attacks the king and a rook, but the player has just taken one',
    example: {
      fen: 'r6r/p3k1p1/4p2p/1p1p4/1PpPnB2/P1n1PB2/5PPP/R1R3K1 b - - 2 23',
      last: 'h8f8',
      move: 'f3e4',
      looks: [
        {
          before: {
            cp: -194,
            moves: 'f4c7 e7d7 c7a5 f8f3 g2f3 c3e2 g1f1 e2c1 a1c1 e4d2 f1e2 d2b3',
          },
          after: { cp: 456, moves: 'c3e2 g1f1 e2c1 a1c1 d5e4 f4e5 g7g5 c1b1 f8c8 b1b2 a7a5 b4a5' },
        },
      ],
    },
  },
  {
    name: 'eFlqxmu9#24, a line opens to a knight, but only a check has kept a pawn from taking it',
    example: {
      fen: 'r2q1rk1/pp2bppp/2n1p3/3p2Bn/3P3P/P1NQ1N2/1PP2PP1/2KR3R w - - 1 12',
      last: 'g2g4',
      move: 'e7g5',
      looks: [
        {
          before: { cp: -9, moves: 'h5f6 d1g1 b7b5 g5f6 e7f6 g4g5 f6e7 d3b5 d8c7 b5d3 a8b8 g1g4' },
          after: { cp: 603, moves: 'h4g5 g7g6 g4h5 b7b5 h1h3 b5b4 c3e2 b4a3 d3a3 a8b8 d1h1 d8a5' },
        },
        {
          before: { cp: -14, moves: 'h5f6 g5f6 e7f6 c1b1 a8c8 f3g5 g7g6 f2f4 c6d4 g5h7 g8h7 h4h5' },
          after: { cp: 640, moves: 'h4g5 b7b5 h1h5 h7h6 d3b5 c6a5 b5d3 a8b8 f3d2 a5c4 d2c4 d5c4' },
        },
      ],
    },
  },
  {
    name: 'TPRccu9f#12, a pawn traps the knight, but that has not passed its test',
    example: {
      fen: 'r1bqk1nr/ppppnpbp/6p1/3Pp3/4P3/2P2N2/PP3PPP/RNBQKB1R w KQkq - 1 6',
      last: 'b1d2',
      move: 'c7c6',
      looks: [
        {
          before: { cp: 6, moves: 'd7d6 f1b5 c7c6 d5c6 b7c6 b5e2 d8c7 e1g1 g8f6 d2c4 d6d5 e4d5' },
          after: { cp: 479, moves: 'd5d6 g8f6 d6e7 d8e7 f1d3 d7d5 e1g1 e8g8 f1e1 f8d8 e4d5 f6d5' },
        },
        {
          before: { cp: -5, moves: 'd7d6 f1b5 c7c6 d5c6 b7c6 b5e2 d8c7 e1g1 g8f6 d2c4 d6d5 e4d5' },
          after: { cp: 474, moves: 'd5d6 g8f6 d6e7 d8e7 f1d3 d7d5 e1g1 e8g8 f1e1 d5e4 d2e4 f6d5' },
        },
      ],
    },
  },
])('nothing about $name', async ({ example }) => {
  expect((await why(example))!.lost).toBeUndefined();
});

describe('about a motif', () => {
  const { after } = fork.looks[1]!;

  test('both looks have to find the same', async () => {
    const other = { cp: 602, moves: 'g5f7 d8c7 e1g1 h8g8 f7g5 e7e6 d2d3 h7h6' };
    expect((await says(butLast(fork, { after: other }))).lost).toBeUndefined();
  });

  test('they may find it with different replies, and the board shows the first one', async () => {
    const { lost } = (await why(twoReplies))!;
    expect(sentence(lost!, de)).toBe(
      'Abzug: Der gegnerische Turm gibt Schach, so fällt dein Läufer.',
    );
    expect(drawn(lost!.marks)).toEqual(['red c2g2', 'red e3g5', 'circle g5']);
  });

  test('the app says nothing if the player gives mate in the end', async () => {
    const mated = { mate: -7, moves: after!.moves };
    expect((await says(butLast(fork, { after: mated }))).lost).toBeUndefined();
  });

  test('what the app can say without one goes before it', async () => {
    // DrWlYz1x#48: the rook takes the knight, and the pawn next to it must not take back.
    const newSquare: Example = {
      fen: '3r4/ppp1b2p/3nk3/4np2/2P1pB2/PP5P/5PP1/3R1RK1 w - - 1 24',
      last: 'f1e1',
      move: 'e5d3',
      looks: [
        {
          before: { cp: 476, moves: 'd6f7 d1d8 e7d8 f4e5 f7e5 e1d1 d8e7 g2g4 f5g4 h3g4 e5g4 b3b4' },
          after: { cp: 429, moves: 'd1d3 b7b6 d3d5 d8g8 e1d1 h7h5 a3a4 h5h4 a4a5 g8h8 a5a6 h8g8' },
        },
        {
          before: { cp: 471, moves: 'd6f7 d1d8 e7d8 e1e2 e5d3 f4e3 c7c5 f2f3 d8f6 a3a4 f7d6 f3e4' },
          after: { cp: 427, moves: 'd1d3 b7b6 d3d5 d8g8 e1d1 h7h5 a3a4 g8c8 d5e5 e6f6 h3h4 d6f7' },
        },
      ],
    };
    expect((await says(newSquare)).lost).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
  });

  test('it says nothing either where a game has stopped without a reason', async () => {
    // Maybe an older version has looked there, which did not know any motifs of the opponent.
    expect((await says(fork, lineOf(fork), true)).lost).toBeUndefined();
  });
});

describe('on boards set up by hand', () => {
  interface Board {
    fen: string;
    wrong: string;
    /** What the engine finds after it. */
    found: string;
    score?: Score;
  }

  const lost = ({ fen, wrong, found, score = { cp: 300 } }: Board) =>
    lostToMotif(play(fen, wrong), readFinding({ ...score, moves: found }));

  const inWords = (board: Board) => {
    const found = lost(board);
    return found ? sentence(found, de) : 'nothing';
  };

  /** The app does not say this, because it has not passed its test, but there is still a rule for it. */
  const falls = 'Dein Springer ist gefangen und fällt.';

  /** A rook attacks a knight on the edge. Pawns cover two of its squares, and two are its own. */
  const edge = {
    fen: '5rk1/2p2ppp/3p4/8/N7/2P5/1B3PPP/6K1 w - - 0 1',
    wrong: 'h2h3',
    found: 'f8a8 g1f1 a8a4 f1e2 g8f8 e2d3 f8e7',
  };

  test('a piece is trapped if each of its moves loses it, too', () => {
    expect(inWords(edge)).toBe(falls);
    expect(drawn(lost(edge)!.marks)).toEqual(['red a8a4', 'circle a4']);
    // Without the pawn on d6 it can go to c5.
    expect(inWords({ ...edge, fen: edge.fen.replace('3p4', '8') })).toBe('nothing');
    // Here a pawn attacks it, and another one covers it. That wins just enough.
    const byPawn = {
      fen: '6k1/1pp2ppp/3p4/8/N7/1PP5/1B3PPP/6K1 w - - 0 1',
      wrong: 'h2h3',
      found: 'b7b5 g1f1 b5a4 b3a4 g8f8 f1e2 f8e7 e2d3',
    };
    expect(inWords(byPawn)).toBe(falls);
  });

  test('it is not if it gets as much for itself', () => {
    const takes = (piece: string) => edge.fen.replace('/8/N7', `/2${piece}5/N7`);
    expect(inWords({ ...edge, fen: takes('p') })).toBe(falls);
    expect(inWords({ ...edge, fen: takes('b') })).toBe('nothing');
  });

  test('it is not if something could take it before', () => {
    // A pawn attacks the knight already, and another one covers it. That wins just enough.
    const attacked = {
      ...edge,
      fen: '5rk1/2p2ppp/3p4/1p6/N7/1PP5/1B3PPP/6K1 w - - 0 1',
      found: 'f8a8 g1f1 b5a4 b3a4 a8a4 f1e2 g8f8 e2d3 f8e7',
    };
    expect(inWords(attacked)).toBe('nothing');
    // Only a check keeps the rook in the corner from taking it, so the queen does not trap it.
    const inCheck = {
      fen: 'r2qr1k1/2p2ppp/3p4/8/N7/2P5/1B3PPP/4R1K1 w - - 0 1',
      wrong: 'e1e8',
      found: 'd8e8 h2h3 a8a4 h3h4 g8f8 h4h5 f8g8',
    };
    expect(inWords(inCheck)).toBe('nothing');
    const elsewhere = {
      ...inCheck,
      fen: inCheck.fen.replace('r2q', '2rq'),
      found: inCheck.found.replace('a8a4', 'e8a4'),
    };
    expect(inWords(elsewhere)).toBe(falls);
    // Here it is a pawn, and another one covers the knight. That wins just enough as well.
    const attackedInCheck = {
      fen: '3r2k1/4p3/6p1/3n3N/2B2PP1/6K1/8/8 w - - 0 1',
      wrong: 'c4d5',
      found: 'd8d5 g3f3 g6h5 g4h5 d5h5 f3g4 h5a5 g4f3 g8f7',
    };
    expect(inWords(attackedInCheck)).toBe('nothing');
  });

  test('it is not if the reply only takes what covers it', () => {
    // The rook has attacked the knight before.
    const uncovered = {
      fen: 'r5k1/2p2ppp/3p4/8/N7/1PP5/1B1n1PPP/6K1 w - - 0 1',
      wrong: 'h2h3',
      found: 'd2b3 g1h2 a8a4 h2g3 g8f8 g3f3 f8e7',
    };
    expect(inWords(uncovered)).toBe('nothing');
  });

  test('it is not as long as another one covers it', () => {
    // The pawn next to it goes on, and only then the rook can take the knight.
    const covered = {
      ...edge,
      fen: '5rk1/2p2ppp/3p4/8/N7/1PP5/1B3PPP/6K1 w - - 0 1',
      found: 'f8a8 b3b4 a8a4 g1f1 g8f8 f1e2 f8e7 e2d3',
    };
    expect(inWords(covered)).toBe('nothing');
  });

  test('it is not if a check or its own king keeps it where it is', () => {
    // The pawn gives way to the rook, and attacks the other one on the last rank.
    const inCheck = {
      fen: '6k1/5ppp/8/8/8/rp6/6PK/2RR4 w - - 0 1',
      wrong: 'h2h3',
      found: 'b3b2 h3h2 b2c1q d1c1 g8f8 h2h1 f8e7 h1h2',
    };
    expect(inWords(inCheck)).toBe('nothing');
    // The bishop stands between its king and the rook. Then all of them take on its square.
    const pinned = {
      fen: '6k1/5ppp/8/3R4/3R4/4p3/6PP/r2B2K1 w - - 0 1',
      wrong: 'h2h3',
      found: 'e3e2 h3h4 e2d1q d4d1 a1d1 d5d1 g8f8 h4h5 f8e7 h5h6',
    };
    expect(inWords(pinned)).toBe('nothing');
  });

  test('with a skewer, the piece in front must not be able to cover the one behind it', () => {
    const skewer = {
      fen: '1r4k1/5ppp/8/8/8/7R/4K2P/8 w - - 0 1',
      wrong: 'e2e3',
      found: 'b8b3 e3e4 b3h3 e4e5 g8f8 e5d5 f8e7',
    };
    expect(inWords(skewer)).toBe('Spieß: Weicht dein König, fällt dein Turm dahinter.');
    // From f3 the king can go next to its rook, whatever the engine would rather do.
    const covered = {
      fen: '1r4k1/5ppp/8/8/8/7R/5K1P/8 w - - 0 1',
      wrong: 'f2f3',
      found: skewer.found.replace('e3e4', 'f3e4'),
    };
    expect(inWords(covered)).toBe('nothing');
    // On the line the queen would cover the rook, but then she falls herself.
    const queen = {
      fen: '6k1/4bpp1/7p/8/8/8/5PPP/R2Q2K1 w - - 0 1',
      wrong: 'd1d4',
      found: 'e7f6 d4e4 f6a1 e4e8 g8h7 e8e4 g7g6',
    };
    expect(inWords(queen)).toBe('Spieß: Weicht deine Dame, fällt dein Turm dahinter.');
  });

  test('nothing if the engine does not show how it ends', () => {
    // Four half-moves have to pass in which nothing is taken. Until then there may be more to come.
    const tooShort = edge.found.split(' ').slice(0, -1).join(' ');
    expect(inWords({ ...edge, found: tooShort })).toBe('nothing');
  });

  /** A pawn that nobody can stop. */
  const passed = {
    fen: '6k1/5ppp/8/8/8/1p6/5PPP/6K1 w - - 0 1',
    wrong: 'h2h3',
    found: 'b3b2 g1h2 b2b1q h2g3 b1b8 f2f4 b8b3 g3h2',
  };
  const becomesQueen = 'Freibauer: Der gegnerische Bauer wird zur Dame.';

  test('a motif has to begin with the reply', () => {
    expect(inWords(passed)).toBe(becomesQueen);
    // It has gone further before, and the opponent plays something else first.
    const later = {
      ...passed,
      fen: passed.fen.replace('8/1p6/5PPP', '8/8/1p3PPP'),
      found: passed.found.replace('b3b2', 'g8f8'),
    };
    expect(inWords(later)).toBe('nothing');
  });

  test('a mate goes before everything else, and only a queen weighs as much as a later one', () => {
    const inMoves = (mate: number) => ({ score: { mate } });
    expect(inWords({ ...passed, ...inMoves(5) })).toBe('nothing');
    expect(inWords({ ...passed, ...inMoves(6) })).toBe(becomesQueen);
    expect(inWords({ ...edge, ...inMoves(8) })).toBe('nothing');
    expect(inWords({ ...edge, ...inMoves(9) })).toBe(falls);
  });
});
