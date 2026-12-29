import { describe, expect, test } from 'vitest';
import type { Line } from '../board/line';
import { NODES, type Engine } from '../engine/engine';
import { exampleGames } from '../game/example-games.test-support';
import de from '../i18n/de/why';
import { readFinding } from './cases.test-support';
import { askInGame } from './game';
import { play } from './play.test-support';
import { sentence } from './sentence';

type Written = Parameters<typeof readFinding>[0];

/** A blunder in a game at Lichess. */
interface Example {
  fen: string;
  /** What the opponent has just played. */
  last: string;
  move: string;
  /** What the engine finds before and after it, first at a million positions, then at two. */
  looks: { before: Written; after?: Written }[];
}

const lineOf = ({ fen, last, move }: Example) => play(fen, `${last} ${move}`);

/** An engine that finds just this, and that remembers at how many positions it had to look. */
function engineFor({ looks }: Pick<Example, 'looks'>, move: Line) {
  const searches: number[] = [];
  const search: Engine['search'] = ({ turn }, nodes) => {
    searches.push(nodes);
    const look = looks[nodes === NODES ? 0 : 1];
    const found = turn === move.position.turn ? look?.after : look?.before;
    return Promise.resolve(found && readFinding(found));
  };
  return { searches, engine: { search } satisfies Engine };
}

function why(example: Example, line = lineOf(example), hasStopped = false) {
  return askInGame(line, engineFor(example, line).engine, { hasStopped });
}

/** What the move loses, and what the player has missed. */
async function says(...blunder: Parameters<typeof why>) {
  const { lost, missed } = (await why(...blunder))!;
  return { lost: lost && sentence(lost, de), missed: missed && sentence(missed, de) };
}

// The names are those of the games at Lichess, with the number of moves before the blunder. The
// sentences were written by hand while looking at the board.
const queenHangs: Example = {
  fen: 'r2qkbnr/1bpp1ppp/np6/p3p3/Q7/2P3PN/PP1PPP1P/RNB1KBR1 b Qkq - 1 6',
  last: 'b7c6',
  move: 'b1a3',
  looks: [
    {
      before: { cp: -86, moves: 'a4d1 g8f6 d2d4 d8e7 c1g5 g7g6 d4e5 e7e5 d1d4 e5d4 c3d4 f6e4' },
      after: { cp: 965, moves: 'c6a4 f2f3 d7d5 g1h1 f8a3 b2a3 g8e7 e2e3 e8g8 a1b1 e5e4 f3e4' },
    },
    {
      before: { cp: -103, moves: 'a4d1 d7d5 d2d4 f7f6 f2f4 e5e4 e2e3 f6f5 c3c4 g8f6 c4d5 d8d5' },
      after: { cp: 974, moves: 'c6a4 f2f3 d7d5 g1h1 f8a3 b2a3 g8e7 a1b1 f7f6 e2e4 h8f8 f1e2' },
    },
  ],
};

const mateAtOnce: Example = {
  fen: 'q7/2p1r2p/3k4/P7/2PQ4/8/5PPP/5RK1 b - - 5 39',
  last: 'd6c6',
  move: 'c4c5',
  looks: [
    {
      before: { mate: 1, moves: 'd4d5' },
      after: { cp: -667, moves: 'a8a5 d4f6 c6d7 f1d1 d7e8 f6h8 e8f7 h8h7 f7f6 h7h4 f6f7 h4c4' },
    },
    {
      before: { mate: 1, moves: 'd4d5' },
      after: { cp: -669, moves: 'a8a5 d4f6 c6d7 f1d1 d7e8 f6h8 e8f7 h8h7 f7f6 h7h8 f6f7 h8h5' },
    },
  ],
};

const mateInTwo: Example = {
  fen: '8/1Q4B1/p4nk1/1p5r/8/2N1P1pq/PPP4P/R5K1 w - - 1 23',
  last: 'g7f6',
  move: 'g3h2',
  looks: [
    {
      before: { mate: 2, moves: 'h3h2 g1f1 h2f2' },
      after: { cp: 850, moves: 'g1h1 g6f6 a1d1 h5e5 c3d5 e5d5 b7d5 h3e6 d1f1 f6e7 d5g2 e7d6' },
    },
    {
      before: { mate: 2, moves: 'h3h2 g1f1 h2f2' },
      after: { cp: 895, moves: 'g1h1 g6f6 a1d1 h3e3 d1f1 f6g5 c3e4 g5h4 b7e7 h5g5 e7g5 e3g5' },
    },
  ],
};

const bishopTakes: Example = {
  fen: 'rn2kb1r/1pp1pppp/pq3n2/8/2BP2b1/2N2N2/PPPB1PPP/R2QK2R w KQkq - 4 8',
  last: 'c4f7',
  move: 'e8d8',
  // Whoever wants to see it in the app can read in the whole game.
  looks: exampleGames.find(({ id }) => id === 'kGnU5uMW')!.looks,
};

const both: Example = {
  fen: 'rnbqkb1r/p1p1pppp/8/1p2P3/1npN4/8/PPPPQPPP/RNB1K2R w KQkq - 2 7',
  last: 'e1h1',
  move: 'b4c2',
  looks: [
    {
      before: { cp: 833, moves: 'd8d4 b1c3 d4g4 f2f3 g4d4 g1h1 b4c2 c3b5 d4d3 b5c7 e8d8 e2d3' },
      after: { cp: -232, moves: 'd4c2 d8d3 e2d1 b8c6 b1c3 c8b7 c3b5 e8c8 c2e1 d3f5 b5a3 f5e4' },
    },
    {
      before: { cp: 811, moves: 'd8d4 h2h3 b4c2 e2f3 c7c6 d2d3 d4d5 f3g3 c4d3 b1c3 d5c4 c1d2' },
      after: { cp: -225, moves: 'd4c2 d8d3 e2d1 b8c6 b1c3 c8b7 c3b5 e8c8 e5e6 d3f5 b5c3 f5g6' },
    },
  ],
};

interface Said {
  name: string;
  example: Example;
  lost?: string;
  missed?: string;
  /** Older versions were not sure about it in a game, and their halts have kept nothing. */
  isNew?: boolean;
}

test.each<Said>([
  {
    name: 'KrITwtzk#13, the queen was attacked, and White brings out a knight',
    example: queenHangs,
    lost: 'Das drohte schon vorher: Deine Dame fällt.',
  },
  {
    name: 'cwOEqlfx#13, the queen takes a pawn that a knight covers',
    example: {
      fen: 'rn1qk2r/ppp1bpQp/3p1n2/8/2B1P1b1/8/PPPP1PPP/RNB1K1NR b KQkq - 0 6',
      last: 'h8f8',
      move: 'g7h7',
      looks: [
        {
          before: {
            cp: 203,
            moves: 'f2f3 g4h5 g7h6 f8g8 g2g4 d6d5 e4d5 g8g6 h6e3 h5g4 f3g4 f6g4',
          },
          after: { cp: 628, moves: 'f6h7 d2d4 f8g8 b1c3 c7c6 h2h4 b8a6 a2a3 b7b5 c3b5 c6b5 c4b5' },
        },
        {
          before: {
            cp: 242,
            moves: 'b1c3 b8c6 c3d5 h7h5 d2d3 f6d5 c4d5 e7f6 d5c6 b7c6 g7h6 f8g8',
          },
          after: { cp: 628, moves: 'f6h7 d2d4 f8g8 b1c3 c7c6 h2h4 b8a6 a2a3 b7b5 c3b5 c6b5 c4b5' },
        },
      ],
    },
    lost: 'Deine Dame wird auf dem neuen Feld geschlagen.',
  },
  {
    name: 'FR0QqOwh#22, the bishop takes a pawn, and the best move may lose one as well',
    example: {
      fen: 'r2qk2r/pp1nnppp/4p3/b2pPb2/2pP4/P1N1BN2/1PPQBPPP/2KR3R w kq - 2 11',
      last: 'f3h4',
      move: 'f5c2',
      looks: [
        {
          before: { cp: 86, moves: 'b7b5 e3g5 f5e4 f2f3 e4g6 d2e3 d8b6 g5e7 e8e7 f3f4 b5b4 c3d5' },
          after: { cp: 318, moves: 'd2c2 e8g8 g2g3 f7f6 h4g2 a5c3 c2c3 b7b5 g2f4 a7a5 f4e6 b5b4' },
        },
        {
          before: { cp: 67, moves: 'b7b5 e3g5 f5e4 f2f3 e4g6 d2e3 d8b6 g5e7 e8e7 f3f4 b5b4 c3d5' },
          after: { cp: 319, moves: 'd2c2 e8g8 c1d2 f7f6 e5f6 d7f6 d2e1 f6e4 e2g4 b7b5 h4f3 e7f5' },
        },
      ],
    },
    lost: 'Dein Läufer wird auf dem neuen Feld geschlagen.',
  },
  {
    name: 'yDYCdYfm#12, the knight already threatened mate in two moves',
    example: {
      fen: 'rnb1kb1r/pppp1ppp/8/8/4Np1q/8/PPPPQ1PP/R1B1KBNR w KQkq - 2 6',
      last: 'g2g3',
      move: 'f4g3',
      looks: [
        {
          before: {
            cp: -428,
            moves: 'h4e7 g3f4 d7d5 e4f2 b8c6 g1f3 c8f5 e2e7 f8e7 d2d3 e8g8 f1e2',
          },
          after: { mate: 2, moves: 'e4d6 e8d8 d6f7' },
        },
        {
          before: {
            cp: -436,
            moves: 'h4e7 g3f4 d7d5 e4f2 b8c6 g1f3 c8f5 d2d3 e8c8 e2e7 f8e7 f1h3',
          },
          after: { mate: 2, moves: 'e4d6 e8d8 d6f7' },
        },
      ],
    },
    lost: 'Das Matt drohte schon vorher.',
  },
  {
    name: 'DBSQ0Nnb#79, the queen could give mate',
    example: mateAtOnce,
    missed: 'Du konntest sofort mattsetzen.',
  },
  {
    name: 'HzGNpMF8#46, the queen could take the pawn that the other pawn takes',
    example: mateInTwo,
    missed: 'Du hattest Matt in 2 Zügen.',
  },
  {
    name: 'kGnU5uMW#16, the king could take the bishop that has taken a pawn next to him',
    example: bishopTakes,
    missed: 'Du hast nicht zurückgeschlagen.',
    isNew: true,
  },
  {
    name: 'vMliUtjy#48, a knight could attack the king and the rook',
    example: {
      fen: 'r5k1/1q3ppp/1p6/3n4/4b1P1/1P2BN1P/2P1KP2/2QR4 w - - 0 24',
      last: 'f3g5',
      move: 'a8e8',
      looks: [
        {
          before: {
            cp: 525,
            moves: 'd5c3 e2e1 c3d1 c1d1 e4g6 e1e2 b7c6 d1d4 c6c2 e2f1 b6b5 g5f3',
          },
          after: { cp: 91, moves: 'g5e4 e8e4 c2c4 d5f4 e2d2 f4g2 d2c3 e4e8 d1d5 g2e3 f2e3 b6b5' },
        },
        {
          before: {
            cp: 506,
            moves: 'd5c3 e2e1 c3d1 c1d1 e4g6 b3b4 b7c6 b4b5 c6b5 f2f4 a8e8 e1f2',
          },
          after: { cp: 99, moves: 'g5e4 e8e4 c2c4 d5f4 e2d2 f4g2 d2c2 h7h6 d1d8 g8h7 c1d2 b7e7' },
        },
      ],
    },
    missed: 'Gabel: Dein Springer greift König und Turm an.',
  },
  {
    name: 'hkTSBIBg#14, a knight gives itself up for a pawn, and the queen could have taken one',
    example: both,
    lost: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    missed: 'Du konntest den ungedeckten Springer schlagen.',
  },
])('$name', async ({ example, lost, missed, isNew }) => {
  expect(await says(example)).toEqual({ lost, missed });
  const atOldHalt = isNew ? {} : { lost, missed };
  expect(await says(example, undefined, true), 'at a halt without a reason').toEqual(atOldHalt);
});

test.each([
  ['a piece on both sides', both],
  ['a mate', mateAtOnce],
])('all of it can be kept as JSON: %s', async (_, example) => {
  const reasons = await why(example);
  expect(JSON.parse(JSON.stringify(reasons))).toEqual(reasons);
});

describe('the engine', () => {
  const line = lineOf(both);

  test('looks twice, before and after the move, the second time at twice as many positions', async () => {
    const { searches, engine } = engineFor(both, line);
    const { look } = (await askInGame(line, engine))!;
    expect(searches).toEqual([NODES, NODES, 2 * NODES, 2 * NODES]);
    const { before, after } = both.looks[1]!;
    expect(look, 'the last look').toEqual({
      before: readFinding(before),
      after: readFinding(after!),
    });
  });

  test('does not look again if the first look has not led to a reason', async () => {
    const quiet = { cp: 0, moves: 'a7a6 h2h3 a6a5 a2a3' };
    const { searches, engine } = engineFor({ looks: [{ before: quiet, after: quiet }] }, line);
    const { lost, missed } = (await askInGame(line, engine))!;
    expect({ lost, missed }).toEqual({ lost: undefined, missed: undefined });
    expect(searches).toEqual([NODES, NODES]);
  });

  test('does not look for the first time if somebody knows already what it finds', async () => {
    const { searches, engine } = engineFor(both, line);
    const { before, after } = both.looks[0]!;
    const first = { before: readFinding(before), after: readFinding(after!) };
    expect(await askInGame(line, engine, { first })).toEqual(await why(both));
    expect(searches).toEqual([2 * NODES, 2 * NODES]);
  });

  test('leaves the reason open if it does not work, or breaks down in the middle', async () => {
    const [first, second] = both.looks as [Example['looks'][0], Example['looks'][0]];
    expect(await why({ ...both, looks: [] })).toBeUndefined();
    expect(await why({ ...both, looks: [{ before: first.before }] })).toBeUndefined();
    expect(await why({ ...both, looks: [first] })).toBeUndefined();
    expect(await why({ ...both, looks: [first, { before: second.before }] })).toBeUndefined();
  });

  test('stops once nobody wants to know any more', async () => {
    const { signal } = new AbortController();
    const signals: (AbortSignal | undefined)[] = [];
    const { engine } = engineFor(both, line);
    const search: Engine['search'] = (position, nodes, signal) => {
      signals.push(signal);
      return engine.search(position, nodes);
    };
    await askInGame(line, { search }, { signal });
    expect(signals).toEqual(Array(4).fill(signal));
  });
});

test('how the game really went on does not matter', async () => {
  const { fen, last, move, looks } = both;
  // There the knight fell, and nothing else for a while. But the engine has not found that.
  const game = play(fen, `${last} ${move} d4c2 a7a6 a2a3 h7h6 h2h3`).at(2);
  const stopsTooEarly = looks.map((look) => ({ ...look, after: { cp: -225, moves: 'd4c2' } }));
  expect((await says({ ...both, looks: stopsTooEarly }, game)).lost).toBe(undefined);
});

test('a mate can have been a threat although the best line loses the queen', async () => {
  // The pawn attacks her, and the rook can give mate on the last rank.
  const lastRank: Example = {
    fen: '3r2k1/5pp1/7p/8/6PQ/8/5PPP/6K1 b - - 0 1',
    last: 'g7g5',
    move: 'h4g3',
    looks: Array(2).fill({
      before: { cp: -900, moves: 'h4g5 h6g5 h2h3 g8g7 g1h2 g7g6' },
      after: { mate: 1, moves: 'd8d1' },
    }),
  };
  expect((await says(lastRank)).lost).toBe('Das Matt drohte schon vorher.');
});

test('a piece falls for nothing, even if the best line gives it up for a smaller one', async () => {
  // The bishop attacks the queen, and the rook stands behind her. She can take it or be taken.
  const skewer: Example = {
    fen: '6k1/2p2pp1/3p3p/b7/3Q4/8/6PP/6RK b - - 0 1',
    last: 'a5b6',
    move: 'd4f6',
    looks: [
      {
        before: { cp: 759, moves: 'd4b6 c7b6 g1d1 d6d5 d1d5 b6b5 d5b5 g8f8 h1g1 f8e7 g1f1 e7e6' },
        after: { cp: 73, moves: 'g7f6 g1c1 g8f8 g2g4 f8e7 h1g2 c7c5 c1b1 b6d8 g2f3 d6d5 b1b7' },
      },
      {
        before: { cp: 759, moves: 'd4b6 c7b6 g1d1 d6d5 d1d5 g7g6 d5b5 g8g7 b5b6 h6h5 g2g3 f7f6' },
        after: { cp: 74, moves: 'g7f6 g1b1 g8f8 g2g3 f8e7 b1b4 e7e6 h1g2 d6d5 g2f3 b6a5 b4h4' },
      },
    ],
  };
  expect((await says(skewer)).lost).toBe('Deine Dame wird auf dem neuen Feld geschlagen.');
});

test('what the best line gives up for a mate does not count', async () => {
  // The queen could give herself up for the rook, and the other rook gives mate. Instead, the knight
  // steps in between, and a pawn takes it.
  const lastRank: Example = {
    fen: '3r2k1/5ppp/1n1q4/8/2P1P3/8/P4PPP/R5K1 w - - 0 1',
    last: 'a2a4',
    move: 'b6d5',
    looks: Array(2).fill({
      before: { mate: 2, moves: 'd6d1 a1d1 d8d1' },
      after: { cp: -400, moves: 'c4d5 h7h6 h2h3 d6b4 a1a2 b4a5' },
    }),
  };
  expect(await says(lastRank)).toEqual({
    lost: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    missed: 'Du hattest Matt in 2 Zügen.',
  });
});

test('the player can also miss something with a move that ends the game', async () => {
  // The queen takes the last squares of the king, but gives no check. One step further is mate.
  const stalemate: Example = {
    fen: '8/5K1k/8/8/8/8/8/6Q1 b - - 0 1',
    last: 'h7h8',
    move: 'g1g6',
    looks: Array(2).fill({ before: { mate: 1, moves: 'g1g7' } }),
  };
  expect(await says(stalemate)).toEqual({ missed: 'Du konntest sofort mattsetzen.' });
});

describe('it says nothing', () => {
  const nothing = { lost: undefined, missed: undefined };

  /** The example, but something else is found, be it only by the last look. */
  const butLast = (example: Example, found: Partial<Example['looks'][number]>): Example => ({
    ...example,
    looks: example.looks.map((look, i, { length }) =>
      i === length - 1 ? { ...look, ...found } : look,
    ),
  });

  test('about a piece that was not taken back if the opponent could take back as well', async () => {
    // zyAPoxAR#17: the queens would only be exchanged. The move was wrong because the queen no
    // longer protects the pawn in front of the rook.
    const queensMeet: Example = {
      fen: 'r1bqk2r/pppp1pp1/2n2B1p/8/4P3/2Q5/PPP2PPP/R3KBNR b KQkq - 0 8',
      last: 'd8f6',
      move: 'c3e3',
      looks: [
        {
          before: { cp: 56, moves: 'c3f6 g7f6 g1e2 d7d6 e2g3 a7a5 a2a3 c8e6 f1d3 h6h5' },
          after: { cp: 332, moves: 'f6b2 a1d1 c6b4 f1d3 b2c2 g1e2 c2d3 d1d3 b4c2 e1d2 c2e3 d3e3' },
        },
      ],
    };
    expect(await says(queensMeet)).toEqual(nothing);
  });

  test('if the engine takes something else for best when it looks for longer', async () => {
    const quiet = { cp: 90, moves: 'c8b7 b1c3 b4c6 d4c6 b8c6 a2a4 e7e6 a4b5 c6d4 e2e4 d4b5 c3b5' };
    expect((await says(butLast(both, { before: quiet }))).missed).toBe(undefined);
    const longer = { mate: 4, moves: 'h3h2 g1f1 h5f5 f1e1 f5f1 e1f1 h2f2' };
    expect((await says(butLast(mateInTwo, { before: longer }))).missed).toBe(undefined);
  });

  test('if the best move wins with other pieces when the engine looks for longer', async () => {
    // Both the knight and the queen can attack the king and the rook.
    const fork: Example = {
      fen: 'r4k2/5ppp/8/1N6/8/3Q4/8/4K3 b - - 0 1',
      last: 'f8e8',
      move: 'e1e2',
      looks: ['b5c7 e8e7 c7a8 h7h6 e1f2 g7g6 f2g3', 'd3e4 e8d7 e4a8 h7h6 e1f2 g7g6 f2g3'].map(
        (moves) => ({
          before: { cp: 1200, moves },
          after: { cp: -700, moves: 'a8b8 d3d4 h7h6 e2f3 g7g6 f3g3' },
        }),
      ),
    };
    const once = (i: number) => says({ ...fork, looks: Array(2).fill(fork.looks[i]) });
    expect((await once(0)).missed).toBe('Gabel: Dein Springer greift König und Turm an.');
    expect((await once(1)).missed).toBe('Gabel: Deine Dame greift König und Turm an.');
    expect(await says(fork)).toEqual(nothing);
  });

  test('about a loss that only the last look finds', async () => {
    const quiet = { cp: -600, moves: 'a7a6 h2h3 a6a5 a2a3 h7h6 b2b3' };
    const looks = both.looks.map((look, i) => (i === 0 ? { ...look, after: quiet } : look));
    const { lost, missed } = await says({ ...both, looks });
    expect(lost).toBe(undefined);
    expect(missed, 'the other one stands').toBe('Du konntest den ungedeckten Springer schlagen.');
  });

  test('if the move loses more than the player has missed', async () => {
    // Hq6zKq5Q#66: the rook could take the bishop with check. But now it is mate in four moves.
    const isMated: Example = {
      fen: 'r3k3/p1b5/1p1pB3/1PpPp2q/P2nP3/3P1r2/R5Q1/5R1K w q - 0 33',
      last: 'e6h3',
      move: 'f3d3',
      looks: Array(2).fill({
        before: { cp: 2334, moves: 'f3h3 h1g1 e8c8 f1f5 d4f5 e4f5 d8h8 f5f6 h3h1 g1f2 h5h4 f2e2' },
        after: { mate: 4, moves: 'g2g8 e8e7 g8g7 h5f7 f1f7 e7d8 g7g8' },
      }),
    };
    expect(await says(isMated)).toEqual(nothing);
  });

  test('if the best move loses as much', async () => {
    // fR3OIuQS#51: a pawn attacks the bishop, which has nowhere to go.
    const trapped: Example = {
      fen: '2r2rk1/4bpp1/1q2pn2/pp1p3b/3P3P/1B1NBP2/PPPQ4/2KR2NR b - - 1 25',
      last: 'a5a4',
      move: 'b3d5',
      looks: [
        {
          before: { cp: -93, moves: 'c1b1 a4b3 c2b3 b5b4 d3f4 b6a7 f4h5 f6h5 g1e2 c8c6 e2c1' },
          after: {
            cp: 393,
            moves: 'f6d5 g1e2 b5b4 d3c5 d5e3 d2e3 e7c5 d4c5 c8c5 e2d4 f8c8 c1b1 c5d5 h1g1',
          },
        },
        {
          before: { cp: -97, moves: 'c1b1 a4b3 c2b3 b5b4 d3f4 b6a7 f4h5 f6h5 g1e2 c8c6 e2c1' },
          after: { cp: 349, moves: 'f6d5 g1e2 b5b4 d1g1 b4b3 a2b3 a4b3 c2c3 b6a6 c1d1 a6a1 d3c1' },
        },
      ],
    };
    expect(await says(trapped)).toEqual(nothing);
  });

  test('if a pawn takes the piece and becomes a queen', async () => {
    // zwpUwdbt#75: the rook takes the one that has protected the pawn.
    const promotes: Example = {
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
    };
    expect(await says(promotes)).toEqual(nothing);
  });

  test('if the move is the best one', async () => {
    // The queen gives herself up on the last rank, and the rook gives mate there.
    const mates: Example = {
      fen: '3r2k1/5ppp/3q4/8/8/8/P4PPP/R5K1 w - - 0 1',
      last: 'a2a4',
      move: 'd6d1',
      looks: Array(2).fill({
        before: { mate: 2, moves: 'd6d1 a1d1 d8d1' },
        after: { mate: -1, moves: 'a1d1 d8d1' },
      }),
    };
    expect(await says(mates)).toEqual(nothing);
  });

  test('if the opponent could force mate anyway', async () => {
    const lost = { mate: -4, moves: 'a4d1 d8h4 h3f4 h4f4 g3f4 g8e7 d2d3 e7g6 e2e3 g6h4' };
    expect(await says(butLast(queenHangs, { before: lost }))).toEqual(nothing);
  });

  test('if the engine expects another reply when it looks for longer', async () => {
    const quiet = { cp: 300, moves: 'd7d5 a4d1 g8f6 d2d3 f8e7 g1g2 e8g8 e2e3 f8e8 f1e2' };
    expect(await says(butLast(queenHangs, { after: quiet }))).toEqual(nothing);
  });
});
