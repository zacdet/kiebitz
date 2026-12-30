import { describe, expect, test } from 'vitest';
import { saysAtReply, type Settled } from './blunders.test-support';

/** The names are those of the games at Lichess, with the number of moves before the blunder. */
type Blunder = Settled & { name: string };

// The sentences were written by hand while looking at the board.
test.each<Blunder & { lost: string }>([
  {
    name: 'nHLJyBqg#40, the knight has covered the bishop',
    fen: '2kr4/pp1n4/2pbppp1/1n5r/5P2/1P2N2P/PBP3B1/2KR1R2 w - - 2 20',
    last: 'a2a4',
    move: 'b5a3',
    before: { cp: 1, moves: 'd6c5 e3g4 b5c7 g4f6 d7f6 d1d8 c8d8 b2f6 c5e7 f6e5 c7d5 c1d2' },
    after: { cp: 599, moves: 'd1d6 a3c2 c1c2 g6g5 f4f5 e6e5 f1d1 h5h8 b2a3 e5e4 a3b2 d7b6' },
    lost: 'Dein Läufer fällt, weil dein Springer ihn nicht mehr deckt.',
  },
  {
    name: 'peHXcliV#58, the knight has covered a pawn, and gives check in vain',
    fen: '5rk1/2rb1ppp/2n5/5P2/P2pB1P1/1K1P3P/2PR4/R7 w - - 3 29',
    last: 'b3c4',
    move: 'c6a5',
    before: { cp: 415, moves: 'f8d8 c4c5 d7e8 c5b6 c7c8 d2d1 c6e5 a4a5 e5d7 b6a7 d7c5 e4b7' },
    after: { cp: -155, moves: 'c4d4 d7c6 e4c6 a5c6 d4e3 f8e8 e3f4 c7a7 c2c3 f7f6 a1a3 g7g5' },
    lost: 'Dein Bauer fällt, weil dein Springer ihn nicht mehr deckt.',
  },
  {
    name: 'mr6sM6tq#44, one pawn has covered the other',
    fen: '1r2r1k1/2p2pp1/3p2np/N1p1p3/P3P3/1P1P2PP/2P2P2/R4RK1 w - - 1 22',
    last: 'a5c4',
    move: 'c7c6',
    before: { cp: -191, moves: 'g6e7 f2f4 e5f4 f1f4 e7c6 c4e3 b8d8 f4f2 c6b4 a1e1 d8a8 g3g4' },
    after: { cp: 491, moves: 'c4d6 e8d8 d6c4 f7f6 c4a5 d8c8 g1g2 g6f8 f2f4 e5f4 g3f4 f8e6' },
    lost: 'Dein Bauer fällt, weil ein anderer ihn nicht mehr deckt.',
  },
  {
    name: 'zIvM6ZeG#10, the knight has stood between the bishop and the queen',
    fen: 'rnbqk2r/pppp1ppp/5n2/2b1p3/4P3/2NP1N2/PPP2PPP/R1BQKB1R w KQkq - 1 5',
    last: 'c1g5',
    move: 'f6h5',
    before: { cp: -50, moves: 'd7d6 d3d4 e5d4 f3d4 e8g8 d4b3 h7h6 g5h4 c5b4 f1d3 a7a5 a2a4' },
    after: { cp: 935, moves: 'g5d8 d7d6 d8h4 c8g4 c3d5 c5b6 c2c3 c7c6 d5e3 g4f3 g2f3 b6e3' },
    lost: 'Deine Dame fällt, weil dein Springer nicht mehr davor steht.',
  },
  {
    name: '9deuFE8M#37, the knight has stood between the queen and a pawn',
    fen: 'r3r1k1/ppp1bpp1/3p3p/5qN1/6PP/2P5/PPPQ1P2/1K1R3R b - - 0 18',
    last: 'f5g6',
    move: 'g5f3',
    before: { cp: -14, moves: 'f2f4 d6d5 h4h5 g6b6 g5f3 e7a3 d2c1 e8e4 g4g5 a3d6 d1d5 d6f4' },
    after: { cp: 277, moves: 'g6g4 f3h2 g4h5 h2f1 e7f8 f1g3 h5f3 h4h5 e8e5 d2d4 a8e8 d4a7' },
    lost: 'Dein Bauer fällt, weil dein Springer nicht mehr davor steht.',
  },
  {
    name: 'QLWtY1XQ#55, one pawn has stood between the rook and the other',
    fen: '6k1/2p4p/3b2p1/6B1/p2p2P1/P6P/1PP3r1/3KR3 b - - 3 27',
    last: 'g8f7',
    move: 'c2c3',
    before: { cp: -47, moves: 'e1e4 c7c5 g5f4 g2g1 d1d2 d6e7 c2c3 g1g2 d2d3 g6g5 f4e5 g2b2' },
    after: { cp: 341, moves: 'g2b2 e1e4 d4c3 e4a4 f7e6 g5e3 b2a2 a4e4 e6d7 e4a4 a2h2 e3f4' },
    lost: 'Dein Bauer fällt, weil ein anderer nicht mehr davor steht.',
  },
])('$name', async ({ lost, ...blunder }) => {
  expect(await saysAtReply(blunder)).toBe(lost);
});

describe('it says nothing', () => {
  test.each<Blunder>([
    {
      name: 'if the piece could be taken before, too, although it was covered (TATUqXCA#58)',
      fen: '2r1r1k1/pp4pp/5p2/8/2NR1PPP/P3P3/1PP2n2/1K6 w - - 4 29',
      last: 'c4d6',
      move: 'e8e3',
      before: { cp: 439, moves: 'f2g4 d4a4 g4e3 d6e8 c8e8 a4a7 e8b8 a3a4 e3g2 a7a5 g2f4 a5b5' },
      after: { cp: 203, moves: 'd6c8 e3h3 d4d8 g8f7 d8d7 f7f8 d7b7 h3h4 b2b4 h4g4 c8a7 g4f4' },
    },
    {
      name: 'if another piece still covers it (785QaaaV#46)',
      fen: '2k1r1br/1p3R2/1p1bp3/n2p4/2pP2Bp/P1P1P2P/1P1N2P1/R5K1 w - - 4 23',
      last: 'f7g7',
      move: 'h8h7',
      before: { cp: 423, moves: 'd6f8 g7g6 c8c7 a1f1 f8h6 g1f2 a5c6 f2e2 c6e7 g6f6 h6g7 f6f7' },
      after: { cp: 308, moves: 'g7g8 h7e7 g8e8 e7e8 a1f1 a5b3 d2b3 c4b3 g4d1 d6g3 f1f3 c8d7' },
    },
    {
      name: 'if it is also taken after the best move (kJ7O24qd#31)',
      fen: 'r1b1r1k1/p1p2p1p/1p1pq1p1/2bR4/5B2/N4Q1N/PPP1BPPP/2K1R3 b - - 3 15',
      last: 'c8b7',
      move: 'e2c4',
      before: {
        cp: 591,
        moves: 'c2c4 c5a3 f3a3 b7d5 c4d5 e6d5 f4e3 d5g2 h3f4 g2h2 e2f3 h2f4 e3f4 e8e1',
      },
      after: { cp: 503, moves: 'e6e1 f3d1 c5a3 d5d2 a3c5 c4b3 e1d1 c1d1 e8e7 f4g5 e7e5 g5f4' },
    },
    {
      name: 'about a pawn if a bigger piece falls as well (yLuUDWYa#29)',
      fen: 'r1bq1rk1/pp4pp/2p5/3pP3/B3Np1b/P3B2P/1PP2PP1/R2Q1RK1 b - - 0 14',
      last: 'f4e3',
      move: 'e4c5',
      before: { cp: -301, moves: 'f2e3 d5e4 a4b3 g8h8 d1d8 f8d8 f1f7 b7b6 b3c4 b6b5 c4a2 a7a5' },
      after: { cp: 602, moves: 'h4f2 g1h1 d8h4 e5e6 f8f6 a4b5 c8e6 c5e6 f6e6 b5e2 e6e7 b2b4' },
    },
    {
      name: 'about a pawn behind another one if the blunder loses more than that (manI7REB#23)',
      fen: 'r1b2rk1/ppq2ppp/2Nbpn2/3p4/1P1P1P2/2PB4/P5PP/RNBQ1RK1 b - - 0 11',
      last: 'b7c6',
      move: 'f4f5',
      before: {
        cp: -119,
        moves:
          'a2a4 a7a5 b4b5 c8d7 c1a3 d6a3 a1a3 f8b8 b5c6 d7c6 d1c1 b8b6 d3c2 a8b8 b1d2 c6e8 f1f3 b6c6 h2h3 f6h5',
      },
      after: {
        cp: 526,
        moves:
          'd6h2 g1h1 e6f5 b1d2 f6e4 a2a4 h2d6 h1g1 f8e8 d2f3 f7f6 b4b5 c8e6 d1c2 a8c8 b5c6 d6g3 a1b1 c7c6 d3b5 c6c3 c2c3 e4c3',
      },
    },
    {
      name: 'about a pawn if more is missing later on, be it only for a while (QvUz2rKZ#34)',
      fen: 'r3r1k1/ppp3b1/n2ppnp1/1N2p1B1/P7/2PP1N1P/1P3PP1/R3K2R w KQ - 3 17',
      last: 'b2b4',
      move: 'c7c6',
      before: { cp: -14, moves: 'e5e4 g5f6 e4f3 f6g7 f3g2 h1g1 g8g7 g1g2 e8h8 e1d2 a8f8 a1h1' },
      after: {
        cp: 448,
        moves:
          'b5d6 e8f8 g5f6 g7f6 d6e4 a6c7 a4a5 c7d5 e1d2 a8c8 h3h4 b7b5 ' +
          'f3g5 c6c5 b4c5 f6e7 g5e6 f8e8 a5a6 c8c6 e6g5 b5b4 c3b4 d5b4 h1b1 c6a6',
      },
    },
  ])('$name', async (blunder) => {
    expect(await saysAtReply(blunder)).toBeUndefined();
  });
});

describe('on boards set up by hand', () => {
  /** The pawn on d6 covers the knight, until it goes on to d5. */
  const goesOn: Settled = {
    fen: '6k1/5ppp/3p4/4n3/8/8/5PPP/4R1K1 w - - 0 1',
    last: 'g1h1',
    move: 'd6d5',
    before: { cp: 300, moves: 'g8f8 h1g1 f8e7 g1f1 e7d7 f1e2' },
    after: { cp: 400, moves: 'e1e5 g8f8 h1g1 f8g8 g1f1 g8f8 f1e2' },
  };

  test('a pawn that goes on no longer covers the knight next to it', async () => {
    expect(await saysAtReply(goesOn)).toBe(
      'Dein Springer fällt, weil dein Bauer ihn nicht mehr deckt.',
    );
  });

  test.each<Settled & { name: string; lost: string }>([
    {
      name: 'a bishop in front of the queen has covered her as well, but the king still does',
      fen: 'rnbqkb1r/ppp2ppp/3p1n2/4p3/4P3/3P4/PPP1BPPP/RNBQK1NR b KQkq - 0 4',
      last: 'c8g4',
      move: 'e2f1',
      before: { cp: 0, moves: 'f2f3 g4e6 b1c3 f8e7 g1h3 e8g8' },
      after: { cp: 800, moves: 'g4d1 e1d1 f8e7 b1c3 e8g8 h2h3 h7h6' },
      lost: 'Deine Dame fällt, weil dein Läufer nicht mehr davor steht.',
    },
    {
      name: 'a rook in front of the queen, with another one that still covers her',
      fen: '3r2k1/5ppp/8/8/8/8/P2R1PPP/3QR1K1 b - - 0 1',
      last: 'h7h6',
      move: 'd2b2',
      before: { cp: 900, moves: 'd2d8 g8h7 h2h3 g7g6 g1h2 h7g7' },
      after: { cp: -400, moves: 'd8d1 e1d1 g7g6 h2h3 g8g7 g1h2' },
      lost: 'Deine Dame fällt, weil dein Turm nicht mehr davor steht.',
    },
  ])('$name', async ({ lost, ...blunder }) => {
    expect(await saysAtReply(blunder)).toBe(lost);
  });

  test('nothing if the opponent gives mate in the end, unless that is far away', async () => {
    const { moves } = goesOn.after;
    expect(await saysAtReply({ ...goesOn, after: { mate: 8, moves } })).toBeUndefined();
    expect(await saysAtReply({ ...goesOn, after: { mate: 9, moves } })).toBe(
      'Dein Springer fällt, weil dein Bauer ihn nicht mehr deckt.',
    );
  });

  test('nothing if the best move loses the knight at once as well', async () => {
    const before = { cp: 300, moves: 'g8f8 e1e5 f8g8 e5e1 g8f8 h1g1' };
    expect(await saysAtReply({ ...goesOn, before })).toBeUndefined();
  });

  test('nothing if the rook still covers the knight, but may not take back', async () => {
    // On d2, the rook leaves the king alone with the rook on e8.
    const leavesTheKing: Settled = {
      fen: '4r1k1/1b3ppp/8/3N4/8/8/5PPP/3R2K1 b - - 0 1',
      last: 'h7h6',
      move: 'd1d2',
      before: { cp: 0, moves: 'd5e3 b7c6 h2h3 g7g6 g1h2 g8g7' },
      after: { cp: 500, moves: 'b7d5 h2h3 g7g6 g1h2 g8g7 h2g3' },
    };
    expect(await saysAtReply(leavesTheKing)).toBeUndefined();
  });

  describe('about a pawn', () => {
    /** The same with a pawn on e5. The rook on a1 may take another one, on a7. */
    const pawnGoesOn: Settled = {
      fen: '6k1/pp3ppp/3p4/4p3/8/8/5PPP/R3R1K1 w - - 0 1',
      last: 'g1h1',
      move: 'd6d5',
      before: { cp: 300, moves: 'a7a6 h1g1 g8f8 g1f1 h7h6 f1e2' },
      after: { cp: 100, moves: 'e1e5 a7a6 h1g1 h7h6 g1f1 g8h7' },
    };

    test('if that is what the blunder is about', async () => {
      expect(await saysAtReply(pawnGoesOn)).toBe(
        'Dein Bauer fällt, weil ein anderer ihn nicht mehr deckt.',
      );
    });

    test('nothing if the blunder costs five pawns or more, because there must be more to it', async () => {
      const { before, after } = pawnGoesOn;
      expect(await saysAtReply({ ...pawnGoesOn, after: { ...after, cp: 199 } })).toBeDefined();
      expect(await saysAtReply({ ...pawnGoesOn, after: { ...after, cp: 200 } })).toBeUndefined();
      const { moves } = after;
      expect(
        await saysAtReply({ ...pawnGoesOn, before, after: { mate: 9, moves } }),
      ).toBeUndefined();
    });

    test('nothing if the best move loses a pawn, too', async () => {
      const before = { cp: 300, moves: 'g8f8 a1a7 h7h6 h1g1 f8g8 g1f1' };
      expect(await saysAtReply({ ...pawnGoesOn, before })).toBeUndefined();
    });

    test('nothing if the opponent has more than two pawns of it at the very end', async () => {
      const after = { cp: 900, moves: 'e1e5 a7a6 e5d5 h7h6 d5d8 g8h7 a1a6' };
      expect(await saysAtReply({ ...pawnGoesOn, after })).toBeUndefined();
    });
  });

  test('the king that castles no longer covers the knight on the other side', async () => {
    const castles: Settled = {
      fen: 'r2q2k1/5ppp/8/8/8/8/3N1PPP/4K2R b K - 0 1',
      last: 'a8b8',
      move: 'e1h1',
      before: { cp: -500, moves: 'd2f3 g7g6 g2g3 g8g7 e1e2 h7h6' },
      after: { cp: 900, moves: 'd8d2 g2g3 g7g6 g1g2 g8g7 h2h3 h7h6' },
    };
    expect(await saysAtReply(castles)).toBe(
      'Dein Springer fällt, weil dein König ihn nicht mehr deckt.',
    );
  });

  test('nothing if the player was in check and had to do something', async () => {
    // The knight on c3 covers the bishop on d5 until it steps in front of the king.
    const check: Settled = {
      fen: '3r1r1k/5ppp/8/3B4/8/2N5/5PPP/4K3 b - - 0 1',
      last: 'f8e8',
      move: 'c3e4',
      before: { cp: 0, moves: 'e1f1 g7g6 g2g3 h8g7' },
      after: { cp: 500, moves: 'd8d5 h2h3 h7h6 g2g4 g7g6 f2f3 h8g7' },
    };
    expect(await saysAtReply(check)).toBeUndefined();
  });
});
