import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import { play } from './play.test-support';
import { why } from './why';

interface Case {
  /** The puzzle at Lichess, and what there is to see in it. */
  name: string;
  fen: string;
  moves: string;
  side: Color;
}

const explain = ({ fen, moves, side }: Case, ...themes: string[]) =>
  why(play(fen, moves).first(), side, themes);

test.each<Case & { kind: string }>([
  {
    name: 'yQqv5, the knight on e8 falls, but it ends in mate',
    fen: '2R2k2/4r1p1/3r1nBp/8/6P1/2p4P/3bRP2/6K1 b - - 1 36',
    moves: 'f6e8 c8e8 e7e8 e2e8',
    side: 'white',
    kind: 'mate',
  },
  {
    name: 'grwsq, a new queen is worth more than the rook it forks',
    fen: 'R7/P4pkp/1r4p1/2b1p3/8/5P1P/5PK1/8 b - - 0 33',
    moves: 'b6b7 a8g8 g7g8 a7a8q g8g7 a8b7',
    side: 'white',
    kind: 'passedPawn',
  },
  {
    name: 'LafQP, the skewer wins a bishop, the first move only two pawns',
    fen: '2qr2k1/p3b1p1/1p2b2p/2p1Qp2/2P2P2/1P2B3/P1B3PP/5RK1 w - - 2 24',
    moves: 'c2f5 e6f5 e5e7 d8e8 e7d6 e8e3',
    side: 'black',
    kind: 'skewer',
  },
  {
    name: 'TAgy2, the first move wins a bishop, the fork after it less',
    fen: '2rqk2r/4bp2/p4n1p/1pnp2p1/1Q6/2PB1NB1/PP3PPP/RN2R1K1 w k - 2 17',
    moves: 'f3d4 c5d3 b4e7 d8e7 e1e7 e8e7',
    side: 'black',
    kind: 'hangingPiece',
  },
  {
    name: 'htH6b, the pin is why the bishop has too little cover',
    fen: 'r5k1/2p1qppp/3p1n2/4p3/1P2P3/BQPP1N2/5RPP/rN4K1 w - - 4 18',
    moves: 'b3b2 a8a3 b2a3 a1a3',
    side: 'black',
    kind: 'pin',
  },
  {
    name: 'JNpmf, both win a knight, but the fork explains more',
    fen: 'r4rk1/1pp3pp/p1p3n1/4N1B1/4b1P1/2P4P/PP3P2/3R1RK1 w - - 1 18',
    moves: 'f1e1 g6e5 e1e4 e5f3 g1g2 f3g5',
    side: 'black',
    kind: 'fork',
  },
  {
    name: 'JSCT3, against the best reply the fork wins less than the bishop',
    fen: '3r2k1/pp2qp1p/6pP/6N1/8/1b1p2P1/1Q4BK/8 b - - 1 31',
    moves: 'f7f6 b2b3 g8f8 g5e6',
    side: 'white',
    kind: 'hangingPiece',
  },
])('of several motifs, the one that wins most explains it: $name', ({ kind, ...example }) => {
  expect(explain(example).motif?.kind).toBe(kind);
});

const fork: Case = {
  name: 'y0Utw, a fork',
  fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
  moves: 'a5c6 f4e2 g1h2 e2g3',
  side: 'black',
};

test.each([
  ['crushing deflection fork middlegame short', 'deflection'],
  ['advantage fork long middlegame sacrifice', 'fork'],
  ['crushing endgame long pawnEndgame quietMove zugzwang', 'zugzwang'],
  ['advantage endgame rookEndgame veryLong', 'rookEndgame'],
  ['crushing long middlegame', 'middlegame'],
  ['short', undefined],
])('of the themes "%s" it names the one that says most: %s', (themes, theme) => {
  expect(explain(fork, ...themes.split(' ')).theme).toBe(theme);
});

test('a strategy puzzle only has a theme, whatever there is to see', () => {
  expect(explain(fork, 'other', 'kingSafety')).toEqual({ theme: 'kingSafety' });
});

test('any other puzzle also says what its solution brings', () => {
  expect(explain(fork, 'short')).toMatchObject({ gain: 'material', motif: { kind: 'fork' } });
});
