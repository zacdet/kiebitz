import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import type { Area } from '../progress/result';
import { play } from './play.test-support';
import { why } from './why';

interface Case {
  /** The puzzle at Lichess, and what there is to see in it. */
  name: string;
  fen: string;
  moves: string;
  side: Color;
}

const explain = (
  { fen, moves, side }: Case,
  themes = '',
  area: Area = 'tactics',
  practised?: string[],
) => why(play(fen, moves).first(), side, { area, themes: themes.split(' ') }, practised);

test.each<Case & { says: string }>([
  {
    name: 'yQqv5, first of all mate, even if a rook falls before it',
    fen: '2R2k2/4r1p1/3r1nBp/8/6P1/2p4P/3bRP2/6K1 b - - 1 36',
    moves: 'f6e8 c8e8 e7e8 e2e8',
    side: 'white',
    says: 'givesMate',
  },
  {
    name: 'grwsq, a new queen is worth more than the rook it forks',
    fen: 'R7/P4pkp/1r4p1/2b1p3/8/5P1P/5PK1/8 b - - 0 33',
    moves: 'b6b7 a8g8 g7g8 a7a8q g8g7 a8b7',
    side: 'white',
    says: 'getsThrough',
  },
  {
    name: '0A577, and more than the rook that the first move takes',
    fen: '8/3PR1p1/5pkp/8/4P3/1p4P1/3r3P/4K3 b - - 1 37',
    moves: 'b3b2 e1d2 b2b1q d7d8q',
    side: 'white',
    says: 'getsThrough',
  },
  {
    name: '61Yuz, and less than the queen that it wins behind the king',
    fen: '8/p2k4/7P/8/5P2/r1R3PK/1p6/8 w - - 0 46',
    moves: 'h6h7 b2b1q h7h8q b1h1 h3g4 h1h8',
    side: 'black',
    says: 'hasToMove',
  },
  {
    name: 'TAgy2, the first move takes a bishop, but its fork wins the queen',
    fen: '2rqk2r/4bp2/p4n1p/1pnp2p1/1Q6/2PB1NB1/PP3PPP/RN2R1K1 w k - 2 17',
    moves: 'f3d4 c5d3 b4e7 d8e7 e1e7 e8e7',
    side: 'black',
    says: 'attacksBoth',
  },
  {
    name: 'JNpmf, knight or bishop, so it is the knight that the first move takes',
    fen: 'r4rk1/1pp3pp/p1p3n1/4N1B1/4b1P1/2P4P/PP3P2/3R1RK1 w - - 1 18',
    moves: 'f1e1 g6e5 e1e4 e5f3 g1g2 f3g5',
    side: 'black',
    says: 'hasNoCover',
  },
  {
    name: 'htH6b, a pin is why the bishop that the first move takes has too little cover',
    fen: 'r5k1/2p1qppp/3p1n2/4p3/1P2P3/BQPP1N2/5RPP/rN4K1 w - - 4 18',
    moves: 'b3b2 a8a3 b2a3 a1a3',
    side: 'black',
    says: 'cannotTakeBack',
  },
  {
    name: 'V62qF, a check is why nobody takes back after the first move',
    fen: '4N1k1/p1R2N1p/4p1p1/4P3/1B1b3P/3b4/5rP1/6K1 w - - 2 30',
    moves: 'e8f6 f2f6 g1h2 f6f7 c7c8 g8g7',
    side: 'black',
    says: 'nobodyCanTakeBack',
  },
  {
    name: '8ezsl, the first move takes nothing, so it is what explains more',
    fen: 'rnbqk2r/pp2nppp/1b2p3/3pP3/1P6/P1NB4/2P2PPP/R1BQK1NR b KQkq - 2 8',
    moves: 'b6d4 d3b5 b8c6 d1d4',
    side: 'white',
    says: 'clearsTheWay',
  },
])('of several motifs, the one that wins most explains it: $name', ({ says, ...example }) => {
  expect(explain(example).motif?.says).toBe(says);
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
  expect(explain(fork, themes).theme).toBe(theme);
});

test.each([
  ['other kingSafety coordination', ['kingSafety'], 'kingSafety'],
  // Of several, again the one that says most
  ['initiative development space', ['initiative', 'development'], 'development'],
  // One of them without a name, and one that the puzzle does not have
  ['crushing deflection defensiveMove', ['equality', 'defensiveMove'], 'defensiveMove'],
  ['deflection equality short', ['equality', 'defensiveMove'], 'deflection'],
])(
  'of the themes "%s" it first names one that the player practises: %s',
  (themes, practised, theme) => {
    expect(explain(fork, themes, 'strategy', practised)).toEqual({ theme });
    // What the board proves still says more.
    expect(explain(fork, themes, 'tactics', practised)).toMatchObject({
      motif: { kind: 'fork' },
      theme,
    });
  },
);

test('a strategy puzzle only has a theme, whatever there is to see', () => {
  expect(explain(fork, 'other kingSafety', 'strategy')).toEqual({ theme: 'kingSafety' });
  // Not even if the app does not know the theme.
  expect(explain(fork, 'new', 'strategy')).toEqual({});
});

test('any other puzzle also says what its solution brings', () => {
  expect(explain(fork, 'short')).toMatchObject({ gain: 'material', motif: { kind: 'fork' } });
});

test('it explains the rest of the solution, but counts what all of it brings', () => {
  // la1Yk: White wins the queen for a bishop. After that, both sides only exchange pieces.
  const solution = play(
    'r7/pb4kp/1p1pp1p1/1Pp5/2P1n3/1Nq2BP1/P3QP1P/1K5R b - - 0 23',
    'c3f3 e2f3 e4d2 b3d2 b7f3 d2f3',
  );
  const about = { area: 'tactics' as const, themes: [] };
  expect(why(solution.at(1), 'white', about)).toMatchObject({
    gain: 'material',
    motif: { says: 'hasNoCover' },
  });
  expect(why(solution.at(3), 'white', about)).toEqual({ gain: 'material' });
});
