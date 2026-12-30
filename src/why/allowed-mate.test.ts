import { describe, expect, test } from 'vitest';
import { NODES, type Engine, type Score } from '../engine/engine';
import de from '../i18n/de/why';
import { lostToMate } from './allowed-mate';
import { engineFor, lineOf, says, why, type Example } from './blunders.test-support';
import { readFinding, type WrittenFinding } from './cases.test-support';
import { askInGame } from './game';
import { play } from './play.test-support';
import { sentence } from './sentence';

/** The rook leaves its back rank and takes a pawn. */
const leaves: Example = {
  fen: 'r5k1/1p3ppp/1p2p3/8/4p1P1/8/P4P1P/2RR2K1 w - - 0 25',
  last: 'c1c7',
  move: 'a8a2',
  unmoved: { cp: 670, moves: 'd1c1 a8f8 c7c8 b6b5 c8f8 g8f8 c1b1 b7b6 b1b5 e6e5' },
  looks: [
    {
      before: { cp: -530, moves: 'g7g5 d1d7 a8f8 g1f1 g8g7 c7b7 h7h6 b7b6 f8c8 f1e1 c8a8 d7d2' },
      after: { mate: 1, moves: 'd1d8' },
    },
    {
      before: { cp: -560, moves: 'g7g5 d1d7 a8f8 g1f1 g8g7 c7b7 h7h6 b7b6 f8c8 f1e1 c8c1 d7d1' },
      after: { mate: 1, moves: 'd1d8' },
    },
  ],
};

interface Said {
  /** The name of the game at Lichess, with the number of moves before the blunder. */
  name: string;
  example: Example;
  lost: string;
}

// The sentences were written by hand while looking at the board.
test.each<Said>([
  {
    name: 'sBWFsuJC#50, the rook has left its back rank',
    example: leaves,
    lost: 'Dein Turm hielt vorher das Matt auf.',
  },
  {
    name: 'ibXbLwh1#40, the king steps to where he gets one check after the other',
    example: {
      fen: '2kr4/p4p1p/6p1/1bp5/5P2/2Q5/P1PNq1PP/2KR3R w - - 0 20',
      last: 'c3c5',
      move: 'c8d7',
      looks: [
        {
          before: {
            cp: -1062,
            moves: 'c8b8 h1e1 e2g2 c5b5 g2b7 b5b7 b8b7 d2c4 d8d1 e1d1 h7h6 c4d6',
          },
          after: { mate: 4, moves: 'd2e4 e2d1 h1d1 b5d3 d1d3 d7e6 c5e5' },
        },
        {
          before: {
            cp: -1084,
            moves: 'c8b8 h1e1 e2g2 c5b5 g2b7 b5b7 b8b7 e1e7 b7b8 e7f7 h7h6 d2b3',
          },
          after: { mate: 4, moves: 'd2e4 e2d1 h1d1 b5d3 d1d3 d7e6 c5e5' },
        },
      ],
    },
    lost: 'Dein König läuft ins Matt.',
  },
  {
    name: 'Kapjgget#113, the pawn goes to the only square that the king in the corner has',
    example: {
      fen: 'K2k4/3n4/P7/8/8/8/8/R7 b - - 6 56',
      last: 'd8c7',
      move: 'a6a7',
      unmoved: { cp: 0, moves: 'd7b6 a8a7 b6c8 a7a8 c8b6' },
      looks: [
        {
          before: { cp: 767, moves: 'a8a7 d7b8 a1c1 b8c6 c1c6 c7c6 a7b8 c6d7 b8b7 d7e6 a6a7 e6f5' },
          after: { mate: 1, moves: 'd7b6' },
        },
        {
          before: { cp: 782, moves: 'a8a7 d7b8 a1c1 b8c6 c1c6 c7c6 a7b8 c6d7 a6a7 d7e6 b8c8 e6d6' },
          after: { mate: 1, moves: 'd7b6' },
        },
      ],
    },
    lost: 'Dein Bauer nimmt deinem König das Fluchtfeld, so wird er matt.',
  },
  {
    name: '60zdmjKq#61, the pawn stands between the queens',
    example: {
      fen: '4r1k1/1p3p2/3b2p1/3p2P1/p2q2pQ/P7/1P3RKP/5R2 b - - 3 30',
      last: 'd4e5',
      move: 'h2h3',
      unmoved: { cp: 583, moves: 'e5e4 g2g1 d6c5 h4g3 e8e5 f1c1 c5e3 c1c8 g8g7 c8c3' },
      looks: [
        {
          before: {
            cp: -110,
            moves: 'f2f4 e5e3 f4a4 d5d4 h4f2 e3b3 a4d4 d6c5 d4d3 b3c4 f2d2 c5b6',
          },
          after: { mate: 1, moves: 'e5h2' },
        },
        {
          before: { cp: -94, moves: 'f2f4 e5e3 f4a4 d5d4 h4f2 e3e4 g2g1 e4e7 a4c4 d6b8 c4c1 d4d3' },
          after: { mate: 1, moves: 'e5h2' },
        },
      ],
    },
    lost: 'Dein Bauer steht jetzt im Weg, so wird dein König matt.',
  },
])('$name', async ({ example, lost }) => {
  expect((await says(example)).lost).toBe(lost);
});

/** What the opponent’s mate is said to come from, after what the first look finds. */
const about = (fen: string, moves: string, score: Score, line: string) => {
  const lost = lostToMate(play(fen, moves), readFinding({ ...score, moves: line }));
  return lost && sentence(lost, de);
};

describe('it says nothing in games', () => {
  test.each<[why: string, fen: string, moves: string, mate: number, line: string]>([
    [
      // mhv6NPJr#66: before that, it would have been Ra8+ Rc8 Rxc8#.
      'if the rook has left a rank on which it held off nothing',
      '6k1/pp3ppp/4p3/R7/3P1B2/8/P1r3PP/6K1 w - - 0 33',
      'a5a7 c2b2',
      1,
      'a7a8',
    ],
    [
      // JJ7wkhwK#36
      'if the king steps to where he is mated at once',
      'r3kq2/pp2n2r/2n1Qp2/2PN2p1/8/5N2/PPP2PPP/R3K2R w KQq - 1 18',
      'd5f6 e8d8',
      1,
      'e6d7',
    ],
    [
      // 48q60AF5#42
      'if the king steps into the middle of the board and is mated at once',
      'q7/pp1bb3/7p/2np1kp1/8/4P1B1/PPPQB1PP/R5K1 w - - 0 21',
      'a1f1 f5e4',
      1,
      'd2d4',
    ],
    [
      // WgK2OmLD#36
      'if the rook next to its king is what the queen takes',
      'r1b4r/pp4kp/2n3p1/3p3B/4n3/2q1bQB1/P2N2PP/R4RK1 w - - 0 18',
      'g1h1 h8f8',
      1,
      'f3f8',
    ],
    [
      // nfDq2GUn#84: before that, there was a mate in two as well.
      'if the pawn is in the way of a mate that was a threat anyway',
      'R7/8/5Qp1/7p/2PpPp2/7k/6R1/3q2K1 w - - 1 42',
      'g1f2 f4f3',
      2,
      'g2g3 h3h2 f6h4',
    ],
    [
      // qky0uWPK#36: on d8, the queen guarded the way of the king, and on f8 she stands in it.
      'if the queen has left her square, but also takes the escape square from her king',
      'rnbq2k1/pp6/4p2p/2ppBrpQ/8/2P1P2P/PP1NK1P1/R4B1R w - - 1 18',
      'd2f3 d8f8',
      2,
      'h5g6 f8g7 g6g7',
    ],
    [
      // rcYmJ62w#69: before that, there was a mate in five, also with nothing but checks.
      'if there was a mate already that would have taken longer',
      'r1b2r1k/pp6/4p2Q/q6B/3n3P/8/1P6/2K5 b - - 6 34',
      'h8g8 h5g6',
      1,
      'f8f1',
    ],
    [
      // BAN4bVDt#32: without the knight, the king could go to f5, but the bishop could take as well.
      'if the piece takes a square from the king, but is in the way of another one, too',
      'r1b1k3/ppp1n1pr/5p2/2bq4/4N3/2P2N2/PP3PPP/R1BQR1K1 w q - 0 16',
      'd1e2 e7f5',
      3,
      'e4f6 e8f7 e2e8 f7f6 c1g5',
    ],
    // The other moves were never played, but the positions are from real games.
    [
      // cgt7SKNJ#18
      'if it would have been mate a move later without the piece',
      'r2qkbnr/p1p2ppp/1p2b3/8/4Q3/2N1B3/PPP2PPP/R3KB1R w KQkq - 1 9',
      'a1d1 d8f6',
      3,
      'e4a8 e6c8 a8c8 f6d8 c8d8',
    ],
    [
      // BnwEVSXB#64: the queen takes the escape square, but has also left the pawn on f7 alone.
      'if it would only have taken longer without the piece',
      '7r/2p2pk1/p1pq4/5p2/2pPQ1Pr/2P2R1P/PP4K1/R7 w - - 0 32',
      'e4f5 d6h6',
      1,
      'f5f7',
    ],
    [
      // 16jyLHuk#51
      'if a quiet move leads to the mate',
      'r6k/2p2p2/2Pb2pp/p4q1b/P1Q4P/1P3pP1/2P2P2/3RR1K1 b - - 4 25',
      'f5h3 c4d4',
      3,
      'h8h7 d4g7 h7g7 g3g4 h3g2',
    ],
    [
      // bYLlNKER#65
      'if a quiet move comes after a check',
      '6k1/B4p1p/1P4pb/4p3/P1Q5/2P3Pq/5P2/3r1NK1 b - - 1 32',
      'h6e3 c4e2',
      4,
      'h3g3 g1h1 e3f2 e2f2 g3f2 a4a5 d1f1',
    ],
  ])('%s', (_, fen, moves, mate, line) => {
    expect(about(fen, moves, { mate }, line)).toBe(undefined);
  });

  test('if a pawn could have given mate as a knight before that', () => {
    const fen = '4k3/8/8/8/4N2p/3q3P/5pPK/6NR b - - 0 1';
    expect(about(fen, 'e8e7 e4c5', { mate: 1 }, 'd3g3')).toBe(undefined);
    // On another square, that pawn is no danger.
    const other = '4k3/8/8/5p2/4N2p/3q3P/6PK/6NR b - - 0 1';
    expect(about(other, 'e8e7 e4c5', { mate: 1 }, 'd3g3')).toBe(
      'Dein Springer hielt vorher das Matt auf.',
    );
  });

  test('if the second look finds something else', async () => {
    const [first, second] = leaves.looks;
    const quiet = { cp: 20, moves: 'd1d7 a2a8 d7b7 h7h6 b7b6 a8c8' };
    const looks = [first!, { ...second!, after: quiet }];
    expect((await says({ ...leaves, looks })).lost).toBe(undefined);
  });

  test('if the engine stops before the mate, or the mate is a long way off', () => {
    const { fen } = leaves;
    expect(about(fen, 'c1c7 a8a2', { mate: 1 }, 'd1d8')).toBeDefined();
    expect(about(fen, 'c1c7 a8a2', { mate: 6 }, 'd1d8')).toBe(undefined);
    expect(about(fen, 'c1c7 a8a2', { mate: 2 }, 'd1d7')).toBe(undefined);
    expect(about(fen, 'c1c7 a8a2', { cp: 500 }, 'd1d8')).toBe(undefined);
    expect(about(fen, 'c1c7 a8a2', { mate: -1 }, 'd1d8')).toBe(undefined);
  });
});

describe('a mate that was a threat already, with a move that gives no check', () => {
  const looks = (before: WrittenFinding[], after: WrittenFinding) =>
    before.map((found) => ({ before: found, after }));

  // The board proves a sentence for each of them, but the engine knows better.
  test.each<[name: string, example: Example]>([
    [
      // The rook takes the pawn on e6. How it got to f7 is made up.
      'HAbQBGYl#60, in three moves',
      {
        fen: '8/p2R4/4pn1k/3p3p/2r3pK/6P1/P1P1RP1P/8 w - - 0 30',
        last: 'd7f7',
        move: 'f6h7',
        looks: looks(
          [
            { cp: -238, moves: 'f6e4 f7f8 h6g7 f8a8 g7g6 a8h8 c4c3 h8h5 c3c8 e2e4 d5e4 h5e5' },
            { cp: -236, moves: 'f6e4 f7f8 h6g7 f8a8 g7g6 a8g8 g6f7 g8h8 e4f6 h8a8 f7g6 a8a7' },
          ],
          { mate: 2, moves: 'e2e6 h7f6 e6f6' },
        ),
        unmoved: { mate: 3, moves: 'e2e6 c4c6 e6c6 h6g6 c6f6' },
      },
    ],
    [
      'oDYYibz0#49, in four moves',
      {
        fen: '5rk1/p6p/4p1pQ/1ppqp3/8/3P1RPP/PPP5/R5K1 b - - 0 24',
        last: 'd5f3',
        move: 'a1f1',
        looks: looks(
          [
            { cp: -411, moves: 'h6g5 f8f5 g5h4 f3e3 g1h1 f5f2 h4d8 g8g7 d8e7 f2f7 e7e6 e3g3' },
            { cp: -465, moves: 'h6g5 f8f5 g5d8 g8g7 d8e7 f5f7 e7g5 f3e2 g1h1 h7h6 g5g4 e2c2' },
          ],
          { mate: 2, moves: 'f3g3 g1h1 f8f1' },
        ),
        unmoved: { mate: 4, moves: 'f3g3 g1h1 f8f2 h6f8 g8f8 h3h4 f2h2' },
      },
    ],
    [
      'CBdgXVK6#36, in five moves',
      {
        fen: 'r4rk1/ppp2p1p/2n2n2/3p1p2/8/2P3PR/PPQN2P1/2K5 w - - 0 18',
        last: 'c2f5',
        move: 'f6e4',
        looks: looks(
          [
            { cp: -566, moves: 'c6e7 f5f6 e7g6 d2f3 f8e8 h3h1 e8e6 f6f5 a8e8 f5d5 e6b6 d5d3' },
            { cp: -603, moves: 'c6e7 f5f6 e7g6 d2f3 f8e8 h3h1 e8e6 f6f5 c7c6 f3g5 e6e7 g5h7' },
          ],
          { mate: 1, moves: 'f5h7' },
        ),
        unmoved: { mate: 5, moves: 'f5g5 g8h8 g5f6 h8g8 f6g5 g8h8 g5h6 d5d4 h6h7' },
      },
    ],
    [
      'KMPBitiy#25, in five moves',
      {
        fen: 'r2qk2r/ppp2ppp/3p4/2b1p3/2BnP3/P1NPQb2/1PP2P2/R1B2RK1 b kq - 2 12',
        last: 'd8f6',
        move: 'c3d5',
        looks: looks(
          [
            { cp: -623, moves: 'e3g5 f6g6 g1h2 f3e2 h2g2 e2f1 g2f1 c7c6 c3a4 d4c2 g5g6 h7g6' },
            { cp: -625, moves: 'e3g5 f6g6 g1h2 f3e2 h2g2 e2f1 g2f1 g6g5 c1g5 c7c6 c3e2 d4c2' },
          ],
          { mate: 4, moves: 'd4e2 e3e2 f6g6 c1g5 g6g5 g1h2 g5g2' },
        ),
        unmoved: { mate: 5, moves: 'f6h4 c4b5 e8f8 e3f3 d4f3 g1g2 h4g4 g2h1 g4h3' },
      },
    ],
  ])('%s', async (_, example) => {
    expect((await says(example)).lost).toBe(undefined);
    const unmoved = { cp: 200, moves: example.unmoved!.moves };
    expect((await says({ ...example, unmoved })).lost).toMatch(/hielt vorher das Matt auf\.$/);
  });

  test('may take longer than five moves', async () => {
    const { moves } = leaves.unmoved!;
    const lost = async (mate: number) => (await says({ ...leaves, unmoved: { mate, moves } })).lost;
    expect(await lost(5)).toBe(undefined);
    expect(await lost(6)).toBe('Dein Turm hielt vorher das Matt auf.');
    // The player would give mate, not the opponent.
    expect(await lost(-2)).toBe('Dein Turm hielt vorher das Matt auf.');
  });

  test('costs one more search, and only where the app would say something about a mate', async () => {
    const line = lineOf(leaves);
    const { searches, engine } = engineFor(leaves, line);
    await askInGame(line, engine);
    expect(searches).toEqual([NODES, NODES, 2 * NODES, 2 * NODES, NODES]);

    const [first, second] = leaves.looks;
    const quiet = { cp: 20, moves: 'd1d7 a2a8 d7b7 h7h6 b7b6 a8c8' };
    const unsure = engineFor({ looks: [first!, { ...second!, after: quiet }] }, line);
    expect(await askInGame(line, unsure.engine)).toBeDefined();
    expect(unsure.searches).toHaveLength(4);
  });

  test('leaves the reason open if the engine does not answer', async () => {
    expect(await why({ ...leaves, unmoved: undefined })).toBe(undefined);
  });

  test('leaves the reason open if nobody wants to know any more while the engine looks', async () => {
    const line = lineOf(leaves);
    const { searches, engine } = engineFor(leaves, line);
    const wanted = new AbortController();
    const search: Engine['search'] = (position, nodes) => {
      if (searches.length === 4) wanted.abort();
      return engine.search(position, nodes);
    };
    expect(await askInGame(line, { search }, { signal: wanted.signal })).toBe(undefined);
    expect(searches).toHaveLength(5);
  });
});

test('nothing on the board points to a mate', async () => {
  const { lost } = (await why(leaves, lineOf(leaves)))!;
  expect(lost).toEqual({ kind: 'allowedMate', says: 'heldOffMate', pieces: ['rook'] });
});

describe('what the piece has to do with the mate', () => {
  test.each<[name: string, fen: string, moves: string, mate: number, line: string, says: string]>([
    [
      // The rook could take the queen if the pawn were not there at all, and yet it is to blame.
      'a pawn that protected the square of the mate',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'f2f3 e7e5 h2h3',
      2,
      'd8h4 g2g3 h4g3',
      'Dein Bauer hielt vorher das Matt auf.',
    ],
    [
      'a pawn that could have gone in between',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'f2f3 e7e5 g2g4',
      1,
      'd8h4',
      'Dein Bauer hielt vorher das Matt auf.',
    ],
    [
      // KfD87kju#46
      'a pawn that let a bishop give check, up to a mate in five',
      '1r4k1/pqp3pp/6p1/3p4/2N3P1/1PPBP3/P7/2K2R2 w - - 0 23',
      'c4e5 d5d4',
      5,
      'd3c4 g8h8 e5f7 h8g8 f7d8 b7d5 c4d5 g8h8 f1f8',
      'Dein Bauer hielt vorher das Matt auf.',
    ],
    [
      // vY10GWIT#49
      'a rook next to its king, although the mate would only take much longer without it',
      'r4rk1/pppq3p/6p1/8/1P2p2P/P3N1Pn/Q1P2PK1/5R2 b - - 5 24',
      'g8h8 f1h1',
      1,
      'f8f2',
      'Dein Turm nimmt deinem König das Fluchtfeld, so wird er matt.',
    ],
    [
      // There is no pawn any more.
      'a pawn that has become a queen',
      '1n1b1k2/K1P5/Pp6/8/3nb3/8/8/8 b - - 0 1',
      'f8g8 c7b8q',
      1,
      'd4b5',
      'Deine Dame nimmt deinem König das Fluchtfeld, so wird er matt.',
    ],
  ])('%s', (_, fen, moves, mate, line, says) => {
    expect(about(fen, moves, { mate }, line)).toBe(says);
  });
});
