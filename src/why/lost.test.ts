import { describe, expect, test } from 'vitest';
import type { Score } from '../engine/engine';
import de from '../i18n/de/why';
import { says, saysAtReply, type Settled } from './blunders.test-support';
import cases from './cases.json';
import { readFinding, saidAtReply, type Case, type WrittenFinding } from './cases.test-support';
import { lostBy, type Lost } from './lost';
import { play } from './play.test-support';
import { agreed } from './reason';
import { sentence } from './sentence';

const inWords = (lost?: Lost) => (lost ? sentence(lost, de) : 'nothing');

/** What the app says next to the reply to a wrong move in `cases.json`. */
const saysOf = (id: string) =>
  inWords(saidAtReply((cases as Case[]).find(({ puzzle }) => puzzle.id === id)!));

/** What it has to say there, written by hand. */
const expected: [sentence: string, puzzles: string[]][] = [
  [
    'Das Matt drohte schon vorher.',
    ['YWNb6', 'FZ8LM', 'SH9Sy', 'DU60s', 'o8cif', 'h1rCh', 'eLq4d', '0AHmy'],
  ],
  ['Das drohte schon vorher: Deine Dame fällt.', ['y1WjB', 'CBQ3Q', 'kY9Zq']],
  ['Das drohte schon vorher: Dein Turm fällt.', ['R3h6v', '2Judk', 'oBx9L', '6zCdy']],
  ['Das drohte schon vorher: Dein Läufer fällt.', ['gUq8r', '9v8fS']],
  ['Das drohte schon vorher: Dein Springer fällt.', ['qwT4Q']],
  [
    'Deine Dame wird auf dem neuen Feld geschlagen.',
    ['XbyX1', 'NT5NL', 'lvXqI', '6u5wr', 'N5W2V', 'PdH9q'],
  ],
  ['Dein Turm wird auf dem neuen Feld geschlagen.', ['n3MQI', 'JA2w7']],
  ['Dein Springer wird auf dem neuen Feld geschlagen.', ['systE']],
];

test.each(expected)('%s', (sentence, ids) => {
  for (const id of ids) expect.soft(saysOf(id), id).toBe(sentence);
});

test('it says nothing about any other wrong move', () => {
  const speaking = (cases as Case[]).filter(saidAtReply).map(({ puzzle }) => puzzle.id);
  expect(speaking.sort()).toEqual(expected.flatMap(([, ids]) => ids).sort());
});

/** Where a sentence comes to mind that would be wrong, or would leave out what matters. */
const silent: [puzzle: string, because: string][] = [
  // The opponent gives mate, but it was no threat.
  ['Fjwg7', 'the king was in check, so there was something else to do first'],
  ['hfgLG', 'the king was in check, and only the wrong square lets the pawn give mate'],
  ['Wb2nd', 'the bishop itself opens the file for the queen'],
  ['AnbZG', 'the rook itself steps in front of the other one'],
  ['P7mog', 'the queen itself gives up the square of the mate'],
  ['WO7FZ', 'the queen itself gives up the square of the mate'],
  ['NK87g', 'the rook itself leaves the king, and as long as it was there the mate took longer'],
  ['nIFf8', 'that the mate was a threat takes too long to prove'],
  // The opponent could have taken the piece before, but that is not what the move loses.
  ['1FtJL', 'the rook falls after the best move as well'],
  ['CvNvH', 'the bishop falls after the best move as well'],
  ['ejnaq', 'the bishop still hangs after the best move'],
  ['a9Pu5', 'the knight still hangs after the best move'],
  ['Tsr3G', 'whoever took the knight before was mated, as long as the queen stood there'],
  ['T6MU3', 'whoever took the rook before lost a bishop, as long as the queen stood there'],
  ['OZHsI', 'the player gets a rook as well, and what matters is the new queen'],
  ['xQitI', 'a pawn covered the rook, and the move gives that up'],
  // A piece gets taken on its new square, but that is not what matters.
  ['X6Uzw', 'the queen is taken back, and both are gone'],
  ['7xH4y', 'the rook has just taken another one'],
  ['0cEqf', 'only a pawn falls, and the other one becomes a queen'],
  ['DO9zY', 'after the rook the queen falls as well'],
  ['orgOR', 'taking the rook gives mate'],
  ['W6a5K', 'the knight falls, but seven moves later it is mate'],
  ['GoxXt', 'the rook was under threat, but six moves later it is mate'],
  // What the move loses is something that the app has no sentence for.
  ['bkip5', 'at first only a pawn falls, and much later the queen'],
  ['EdjJf', 'the queen only falls after several moves'],
  ['BCmU9', 'the king moves away first'],
  ['J864o', 'both queens go'],
  ['ndrmt', 'the queen has covered the bishop, and does not any more'],
  ['fg9dF', 'a pawn gets through'],
];

test.each(silent)('nothing at %s: %s', (id) => {
  expect(saysOf(id)).toBe('nothing');
});

describe('on boards set up by hand', () => {
  interface Example {
    fen: string;
    wrong: string;
    solution: string;
    /** What the engine finds after the wrong move, search by search. */
    found: string[];
    score?: Score;
  }

  const saysOn = ({ fen, wrong, solution, found, score = { cp: 300 } }: Example) => {
    const lines = [play(fen, wrong), play(fen, solution)] as const;
    const findings = found.map((moves) => readFinding({ ...score, moves }));
    return inWords(agreed(findings.map((finding) => lostBy(...lines, finding))));
  };

  test('it has to stay the same when the engine looks for longer', () => {
    // A knight goes where a pawn takes it.
    const knight = {
      fen: '6k1/5ppp/3p4/8/8/3N4/5PPP/6K1 w - - 0 1',
      wrong: 'd3e5',
      solution: 'd3b4',
    };
    const takes = 'd6e5 h2h3 h7h6 g1f1 g8h7';
    const moves = 'g8f8 h2h3 h7h6 g1f1 f8e7';
    const sentence = 'Dein Springer wird auf dem neuen Feld geschlagen.';
    expect(saysOn({ ...knight, found: [takes] })).toBe(sentence);
    expect(saysOn({ ...knight, found: [takes, takes] })).toBe(sentence);
    expect(saysOn({ ...knight, found: [takes, moves] })).toBe('nothing');
    expect(saysOn({ ...knight, found: [moves, takes] })).toBe('nothing');
  });

  test('nothing if another piece falls when the engine looks for longer', () => {
    // Each rook attacks a knight, and none is covered.
    const knights = {
      fen: '2r1r1k1/5ppp/8/8/8/2N1N3/6PP/7K w - - 0 1',
      wrong: 'h2h3',
      solution: 'c3d5',
    };
    const one = 'c8c3 h1h2 h7h6 h2h1 g8h7 h1h2';
    const other = 'e8e3 h1h2 h7h6 h2h1 g8h7 h1h2';
    const sentence = 'Das drohte schon vorher: Dein Springer fällt.';
    expect(saysOn({ ...knights, found: [one, one] })).toBe(sentence);
    expect(saysOn({ ...knights, found: [other, other] })).toBe(sentence);
    expect(saysOn({ ...knights, found: [one, other] })).toBe('nothing');
  });

  test('a piece falls even if another one covers it that must not take back', () => {
    // If the rook takes the bishop, the other rook gives mate on e1.
    const tied = {
      fen: '4r1k1/5pbp/6p1/8/8/5N2/P4PPP/3R2K1 w - - 0 1',
      wrong: 'f3d4',
      solution: 'g1f1',
      found: ['g7d4 g1f1 d4b6 f1g1 g8g7 g1f1'],
    };
    expect(saysOn(tied)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
  });

  test('a piece can have been under threat although another one covered it', () => {
    // The pawn that attacks the knight is worth less than it is.
    const attacked = {
      fen: '6k1/5ppp/8/8/1p6/2N5/1P3PPP/6K1 w - - 0 1',
      wrong: 'b2b3',
      solution: 'c3d5',
      found: ['b4c3 g1f1 g8f8 f1e2 f8e7 e2d3'],
    };
    expect(saysOn(attacked)).toBe('Das drohte schon vorher: Dein Springer fällt.');
  });

  test('nothing if taking the piece before would not have won more than a pawn', () => {
    // The rook leaves the last rank. If the pawn takes back now, the other one opens for a mate.
    const lastRank = {
      fen: '1rr3k1/5ppp/5b2/8/8/2N5/1P3PPP/3R2K1 w - - 0 1',
      wrong: 'd1d7',
      solution: 'c3d5',
      found: ['f6c3 h2h3 c3b2 d7a7 h7h6 a7a2 b2f6'],
    };
    expect(saysOn(lastRank)).toBe('nothing');
  });

  test('nothing if the wrong move has given up the cover', () => {
    // As long as the pawn covered the knight, taking it won no more than that pawn.
    const cover = {
      fen: '2r3k1/5ppp/5b2/8/8/2N5/1P3PPP/6K1 w - - 0 1',
      wrong: 'b2b4',
      solution: 'c3d5',
      found: ['f6c3 h2h3 h7h6 g1f1 g8h7 f1g1'],
    };
    expect(saysOn(cover)).toBe('nothing');
  });

  test('nothing if the player gave mate to whoever took the piece before', () => {
    // The queen leaves the square from which it threatens mate on g7.
    const mate = {
      fen: '1r4k1/5p1p/5QpB/8/8/1N6/5PPP/6K1 w - - 0 1',
      wrong: 'f6h4',
      solution: 'f6g7',
      found: ['b8b3 h2h3 b3b6 g1h2 f7f5 h4f4'],
    };
    expect(saysOn(mate)).toBe('nothing');
  });

  test('nothing if the pawn that takes the piece becomes a queen', () => {
    const newQueen = {
      fen: '6k1/5p1p/8/8/8/8/1K4p1/7N w - - 0 1',
      wrong: 'b2b3',
      solution: 'h1g3',
      found: ['g2h1q b3b4 h1b1 b4c3 b1c1 c3d3'],
    };
    expect(saysOn(newQueen)).toBe('nothing');
  });

  test('nothing about a mate that the engine does not show to its end', () => {
    // The queen gives herself up on the last rank, and the rook gives mate there.
    const lastRank = {
      fen: '3r2k1/5ppp/3q4/8/8/8/P4PPP/R5K1 w - - 0 1',
      wrong: 'a2a4',
      solution: 'h2h3',
      score: { mate: 2 },
    };
    const moves = 'd6d1 a1d1 d8d1';
    expect(saysOn({ ...lastRank, found: [moves] })).toBe('Das Matt drohte schon vorher.');
    expect(saysOn({ ...lastRank, found: ['d6d1 a1d1'] })).toBe('nothing');
  });

  test('nothing if the same reply would have been stalemate before', () => {
    // The king cannot move. As long as the pawn stands in front of it, the queen gives no check.
    const stalemate = {
      fen: '7k/5K1p/8/8/8/8/8/2Q5 b - - 0 1',
      wrong: 'h7h5',
      solution: 'h7h6',
      found: ['c1h6'],
      score: { mate: 1 },
    };
    expect(saysOn(stalemate)).toBe('nothing');
  });

  test('nothing if a pawn can only take because the wrong move went there', () => {
    // The knight jumps over the square that a pawn has just passed. Another pawn takes it there and
    // opens the way for the rook, which gives mate.
    const passed = {
      fen: '2rkr3/2p1p3/8/8/6n1/8/3PP3/3R3K w - - 0 1',
      wrong: 'e2e4 g4e3',
      solution: 'e2e4 g4f2',
      found: ['d2e3'],
      score: { mate: 1 },
    };
    expect(saysOn(passed)).toBe('nothing');
  });

  test('nothing if it is the player who gives mate in the end', () => {
    const smothered = {
      fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1',
      wrong: 'c4g8',
      solution: 'c4c3',
      found: ['f8g8 h6f7'],
      score: { mate: -1 },
    };
    expect(saysOn(smothered)).toBe('nothing');
  });
});

describe('a threat that costs no more than a pawn, only in games', () => {
  // The names are those of the games at Lichess, with the number of moves before the blunder. The
  // sentences were written by hand while looking at the board.
  /** p3tto183#37: the queen falls. In one line the player gets two bishops for it, in the other one. */
  const queenFalls = {
    fen: '2rq1rk1/p4pbp/1p3np1/3p4/3Qp3/2P4P/PP2BPP1/R1B2RK1 b - - 0 18',
    last: 'f6g4',
    move: 'e2g4',
  };
  const quiet = { cp: -65, moves: 'd4a4 g4h6 f1d1 h6f5 e2g4 d8d6 a4a7 c8a8 a7b7 a8a5' };
  const forTwo = { cp: 498, moves: 'g7d4 g4c8 d4c5 c8a6 d8f6 c1d2 f8d8 a2a4 h7h5 a1d1 f6e5 d2c1' };
  const forOne = { cp: 498, moves: 'g7d4 c3d4 c8c2 b2b3 a7a5 a2a3 g8g7' };

  test('nothing if it costs a pawn in one look, and more in the other', async () => {
    const lostIn = async (...found: WrittenFinding[]) =>
      (await says({ ...queenFalls, looks: found.map((after) => ({ before: quiet, after })) })).lost;
    const sentence = 'Das drohte schon vorher: Deine Dame fällt.';
    expect(await lostIn(forTwo, forTwo)).toBe(sentence);
    expect(await lostIn(forOne, forOne)).toBe(sentence);
    expect(await lostIn(forTwo, forOne)).toBeUndefined();
    expect(await lostIn(forOne, forTwo)).toBeUndefined();
  });

  test.each<Settled & { name: string; lost: string }>([
    {
      name: 'IQ0q0l6K#45, the bishop has already attacked the pawn',
      fen: '5k2/1bq3pp/1p2p1n1/b1pp2Q1/2P5/1R2PN2/4BPPP/6K1 b - - 0 22',
      last: 'b7a6',
      move: 'g1f1',
      before: { cp: 382, moves: 'g5g4 c7d6 b3b1 g6e5 f3e5 d6e5 b1d1 f8e8 h2h4 a6b7' },
      after: { cp: -45, moves: 'a6c4 b3b1 c4e2 f1e2 a5c3 h2h4 c3f6 g5h5 f8g8 f3g5 f6g5 h5g5' },
      lost: 'Das drohte schon vorher: Dein Bauer fällt.',
    },
    {
      name: 'I0X4B5Ea#61, the rook has already attacked the pawn, and the best move wins one itself',
      fen: '5rk1/6pp/p3R1p1/1p1p4/7P/2P5/PP3rPK/6R1 b - - 1 30',
      last: 'f2b2',
      move: 'e6d6',
      before: {
        cp: -63,
        moves:
          'e6a6 b2c2 a6d6 f8f4 h2h3 c2c3 g2g3 d5d4 g1e1 h7h5 d6g6 g8f7 g6d6 f4f3 d6d7 f7g6 d7d6 g6h7 e1g1 f3d3',
      },
      after: {
        cp: 251,
        moves:
          'b2a2 g1e1 a2a4 h2h3 a4e4 e1a1 f8a8 d6d5 e4e8 a1a5 e8f8 g2g3 h7h5 d5c5 f8f5 c5c7 g8h7',
      },
      lost: 'Das drohte schon vorher: Dein Bauer fällt.',
    },
  ])('$name', async ({ lost, ...blunder }) => {
    expect(await saysAtReply(blunder)).toBe(lost);
  });

  test.each<Settled & { name: string }>([
    {
      name: 'nothing if the pawn is also taken after the best move (mFo8D3WK#24)',
      fen: 'rnbqr1k1/1p3ppp/p2b1n2/3pN3/1P6/PBNP4/2P2PPP/R1BQ1RK1 w - - 4 12',
      last: 'e5f3',
      move: 'c8d7',
      before: { cp: -107, moves: 'c8g4 h2h3 d6e5 d3d4 g4f3 d1f3 e5d4 a1b1 d4c3 f3c3 b8c6 c1b2' },
      after: { cp: 340, moves: 'c3d5 d7g4 c1g5 b8d7 d3d4 h7h6 g5h4 g7g5 h4g3 f6d5 g3d6 d5c3' },
    },
    {
      name: 'nothing if it also falls after the best move, for another one (D6uz3HfP#7)',
      fen: 'rnbqkbnr/ppp2ppp/4p3/1B1p4/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 1 3',
      last: 'c7c6',
      move: 'b5a4',
      before: { cp: -9, moves: 'b5d3 d5e4 d3e4 g8f6 b1c3 f6e4 c3e4 c6c5 d2d4 b8c6 c1e3 c5d4' },
      after: { cp: 248, moves: 'd5e4 f3g1 b7b5 a4b3 a7a5 a2a3 g8f6 d2d4 c6c5 g1e2 b8c6 c2c3' },
    },
    {
      name: 'nothing if the blunder costs as much as a rook, because the king is under attack (KcBr63hW#38)',
      fen: '3q1rk1/1pp2pp1/r1n1p2p/b2pP3/p2P2P1/P2PBN2/1PQ2P1P/1K1R3R w - - 1 19',
      last: 'g4g5',
      move: 'c6e7',
      before: {
        cp: 128,
        moves:
          'h6h5 g5g6 f7g6 c2e2 a6b6 b1a2 b6b3 h1g1 d8e7 d1c1 a5b4 e3g5 e7e8 g5e3 f8f7 c1b1 e8f8 g1g6 f7f3 b1g1 f3f5 g6g7 f8g7 g1g7 g8g7',
      },
      after: {
        cp: 513,
        moves:
          'g5h6 d8d7 d1g1 g7g6 h2h4 a6c6 c2e2 c6b6 h4h5 g8h7 e3g5 e7g8 g5c1 d7c6 h5g6 f7g6 g1g6 h7g6 h6h7 g8e7 h7h8r f8h8 h1h8',
      },
    },
    {
      name: 'nothing if the pawn was covered well enough before (wiINJoTu#30)',
      fen: 'r2q1rk1/pb1p2b1/1pnP2pp/2p1pp2/4NP2/2PP2P1/PP4BP/R1BQ1RK1 w - - 0 15',
      last: 'e4f2',
      move: 'g8h8',
      before: { cp: 139, moves: 'e5f4 c1f4 g6g5 f4d2 d8b8 d3d4 c5d4 f1e1 b8d6 c3d4 a8e8 e1e8' },
      after: { cp: 255, moves: 'f4e5 a8c8 f1e1 d8e8 d3d4 g6g5 b2b3 f5f4 g2e4 f4g3 h2g3 c6d8' },
    },
  ])('$name', async (blunder) => {
    expect(await saysAtReply(blunder)).toBeUndefined();
  });
});
