import { makeSquare } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { Line } from '../board/line';
import { written } from '../board/marks.test-support';
import type { Finding, Score } from '../engine/engine';
import de from '../i18n/de/why';
import cases from './cases.json';
import { gameUpTo, readFinding, reasonOf, solutionOf, type Case } from './cases.test-support';
import { named } from './kinds';
import { play } from './play.test-support';
import { agreed, holds, reasonFor, withoutReason, type Missed } from './reason';
import { sentence } from './sentence';

/** What the app says about a wrong move once the engine has found this in the position after it. */
function says(wrong: Line, solution: Line, findings: Finding[]): string {
  const reason = reasonFor(wrong, solution);
  const isSure = reason && findings.every((finding) => holds(reason, wrong, finding));
  return sentence(isSure ? reason : 'unsure', de);
}

const caseOf = (id: string) => (cases as Case[]).find(({ puzzle }) => puzzle.id === id)!;

/** The same for a wrong move in `cases.json`, as long as nobody asks what it loses. */
function saysOf(id: string): string {
  const example = caseOf(id);
  return sentence(named('puzzles', reasonOf(example)) ?? withoutReason(example.cost), de);
}

/** A position with the opponent's last move in it, and what the player does then. */
interface Example {
  fen: string;
  last: string;
  solution: string;
  wrong: string;
  /** What the engine finds after the wrong move. */
  moves: string;
  score?: Score;
}

const linesOf = ({ fen, last, solution, wrong }: Omit<Example, 'moves'>) =>
  [play(fen, `${last} ${wrong}`), play(fen, `${last} ${solution}`).at(1)] as const;

function saysAbout({ moves, score = { cp: 400 }, ...example }: Example): string {
  return says(...linesOf(example), [readFinding({ ...score, moves })]);
}

/** What the app shows on the board, besides the better move. */
const shown = (reason: Missed | undefined) => reason && written(reason.marks).join(' ');

/** What it has to say about every wrong move in `cases.json`, written by hand. */
const expected: [sentence: string, puzzles: string[]][] = [
  [
    'Du konntest sofort mattsetzen.',
    [
      ...['LQdOc', 'yBlB1', '84dS5', 'FZ8LM', 'o8cif', 'kY9Zq', 'Tsr3G', 'OZHsI', 'n3MQI'],
      ...['nIFf8', '0AHmy', 'GoxXt'],
    ],
  ],
  [
    'Du hattest Matt in 2 Zügen.',
    ['lOBw6', 'BQn7c', '9RXPO', 'FuoxS', 'SH9Sy', 'h1rCh', '6u5wr', 'W6a5K'],
  ],
  ['Du hattest Matt in 3 Zügen.', ['gUq8r', 'xQitI']],
  ['Du hast nicht zurückgeschlagen.', ['6NtaD', 'JNIyj', 'TMfZ9', 'R3h6v', 'bkip5', 'oBx9L']],
  ['Dein Läufer konnte die Dame schlagen.', ['GNcNb']],
  ['Dein Turm konnte die Dame schlagen.', ['8td4P']],
  ['Dein Springer konnte den Turm schlagen.', ['33VbG']],
  ['Du konntest die ungedeckte Dame schlagen.', ['ejnaq']],
  ['Du konntest den ungedeckten Turm schlagen.', ['W2kmg', 'wWieF']],
  ['Du konntest den ungedeckten Springer schlagen.', ['EdjJf']],
  ['Dein Bauer wäre zur Dame geworden.', ['u8GDF']],
  ['Gabel: Deine Dame greift König und Turm an.', ['jATUl']],
  ['Gabel: Deine Dame greift König und Springer an.', ['ndrmt']],
  ['Gabel: Deine Dame greift Turm und Springer an.', ['CvNvH']],
  ['Gabel: Dein Springer greift König und Turm an.', ['MxNim', 'systE']],
  ['Spieß: Der König muss weichen, dahinter fällt der Turm.', ['WHz8z']],
  ['Abzug: Dein Springer gibt deinem Läufer den Weg zur gegnerischen Dame frei.', ['W5U35']],
  [
    'Nach deinem Zug setzt der Gegner matt.',
    [
      ...['Fjwg7', 'YWNb6', 'DU60s', 'eLq4d', 'hfgLG', 'Wb2nd', 'AnbZG', 'P7mog', 'WO7FZ'],
      ...['orgOR', 'NK87g'],
    ],
  ],
  [
    'Grund nicht sicher',
    [
      ...['KJT33', 'fVvyO', 'dV1HM', 'b4VD1', 'PqRQw', 'Ps9GL', 'rQmJc', 'TUixM', 'RHBpL'],
      ...['BAQCm', 'Kwgqq', 'MW8M6', 'd1eEK', 'gjIZO', '0tVWZ', 'OjhXd', '62AXb', '4o16w'],
      ...['y1WjB', 'fg9dF', 'XbyX1', '7QC3z', 'ZxytZ', 'CBQ3Q', '2Judk', '9v8fS', 'qwT4Q'],
      ...['NT5NL', 'lvXqI', 'N5W2V', 'JA2w7', '1FtJL', 'a9Pu5', 'T6MU3', 'X6Uzw', '7xH4y'],
      ...['0cEqf', 'DO9zY', 'BCmU9', 'J864o', 'PdH9q', '6zCdy'],
    ],
  ],
];

test.each(expected)('%s', (sentence, ids) => {
  for (const id of ids) expect.soft(saysOf(id), id).toBe(sentence);
});

test('no wrong move is left out', () => {
  const known = (cases as Case[]).map(({ puzzle }) => puzzle.id);
  expect(expected.flatMap(([, ids]) => ids).sort()).toEqual(known.sort());
});

describe('the marks show what the better move is about', () => {
  // The squares were read off the board by hand.
  test.each([
    ['gUq8r', 'the king if it is mate', 'd8'],
    ['JNIyj', 'the piece to take back', 'd6'],
    ['W2kmg', 'the piece that hangs', 'f5'],
    ['MxNim', 'both targets of a fork, and the one that falls', 'b4 c2b4 c2e3'],
    ['WHz8z', 'the piece behind the king', 'a1f1 f1'],
    ['W5U35', 'the piece at the end of the line that opens', 'd4 g7d4'],
    ['u8GDF', 'the square of the new queen', 'g1'],
  ])('%s: %s', (id, _, marks) => {
    const one = caseOf(id);
    expect(shown(reasonFor(gameUpTo(one), solutionOf(one)))).toBe(marks);
  });

  test('the way of a pawn that another piece clears', () => {
    const rookGivesItselfUp = {
      fen: '5R2/3k1P2/2p5/1p2r1p1/p5P1/2P5/2K5/8 b - - 0 34',
      last: 'e5e7',
      solution: 'f8d8 d7d8 f7f8q',
      wrong: 'c2b2',
    };
    expect(shown(reasonFor(...linesOf(rookGivesItselfUp)))).toBe('f7f8 f8');
  });

  test('the way of a pawn that has to take something first', () => {
    const roundTheCorner = {
      fen: '8/8/8/2P2pk1/3P2p1/6p1/2r1Rp1P/5K2 w - - 0 51',
      last: 'e2c2',
      solution: 'g3h2 f1f2 h2h1q',
      wrong: 'g5g6',
    };
    const reason = reasonFor(...linesOf(roundTheCorner));
    expect(shown(reason)).toBe('h1 h2h1');
    expect(makeSquare(reason!.about!)).toBe('g3');
  });
});

// Games at Lichess in which the obvious reason would be wrong. The solution is what the engine takes
// for best if it looks at eight million positions.
describe('says nothing rather than something wrong', () => {
  test.each([
    {
      name: '3Am2nDHS#16, the pawn threatened nothing before the bishop came next to the knight',
      fen: 'rnbqkb1r/ppp2ppp/5n2/3PN3/2p1P3/2N5/PP3PPP/R1BQKB1R w KQkq - 1 8',
      last: 'e5f3',
      solution:
        'c8g4 e4e5 f6d7 d1d4 g4f3 g2f3 b8a6 c1f4 d8h4 e1c1 f8c5 d4d2 h4f2 d2f2 c5f2 c3e4 f2h4 f1c4 a6c5 e4c5 d7c5 c4b5 c7c6',
      wrong: 'f8d6',
      findings: [
        {
          cp: 590,
          moves:
            'e4e5 d8e7 d1e2 e8g8 e5d6 e7d6 e2c4 b8d7 f1e2 d7b6 c4d3 b6d5 c3d5 f6d5 f3g5 f8e8 d3h7 g8f8 h7h8 f8e7 h8g7',
        },
        {
          cp: 590,
          moves:
            'e4e5 d8e7 d1e2 e8g8 e5d6 e7d6 e2c4 b8d7 f1e2 d7b6 c4d3 b6d5 c3d5 f6d5 f3g5 f8e8 d3h7 g8f8 h7h8 f8e7 h8g7',
        },
      ],
    },
    {
      name: '774DoY4x#16, the knight covered a pawn, and not the queen',
      fen: 'r2qkbnr/pp3ppp/2n5/3Np3/2B3b1/5N2/PPPP1PPP/R1BQ1RK1 w kq - 1 8',
      last: 'd2d3',
      solution:
        'd8d6 d5e3 g4h5 c2c3 e8c8 e3f5 d6f6 f5g3 h5f3 d1f3 f6f3 g2f3 f7f6 f3f4 c8b8 c4b5 f8d6 f4e5 c6e5 d3d4 e5f3 g1h1 g7g5 b5e2 f3h4 a2a4 g8e7 a4a5 e7g6 a5a6 b7b6',
      wrong: 'c6d4',
      findings: [
        {
          cp: 586,
          moves:
            'd1e1 f8e7 f3d4 e5d4 e1e5 e8f8 e5f4 h7h5 d5e7 d8e7 f4d4 g8f6 c1f4 e7d7 d4d7 g4d7 a1e1 b7b5 c4b3 h5h4 h2h3',
        },
        {
          cp: 576,
          moves:
            'd1e1 f8e7 f3d4 e5d4 e1e5 e8f8 d5e7 g8e7 c1g5 h7h6 g5e7 d8e7 e5d4 e7d7 d4f4 h6h5 f1e1 h8h6 e1e5 g4e6 c4e6 h6e6 e5h5 a8e8 h5h8 f8e7 f4g5 e7d6 h8e8 d7e8 g5f4 d6d7 f4d4 d7c8',
        },
      ],
    },
    {
      name: 'vw2A7QOy#21, it is the pawns that fall now, the bishops are only exchanged',
      fen: 'rnb1k1nr/ppppq2p/6pb/5p2/3P2P1/5P2/PPP2K1P/RNBQ1BNR b kq - 0 10',
      last: 'f5g4',
      solution:
        'b1c3 h6c1 d1c1 b8c6 h2h3 g4g3 f2g2 c6d4 c1d2 d4e6 c3d5 e7c5 a1e1 g8e7 d5e7 e8e7 h3h4 b7b6 g1h3 c8b7 d2g5 e7f8 g5c5',
      wrong: 'f3g4',
      findings: [
        {
          cp: 462,
          moves:
            'e7h4 f2g2 h6c1 h2h3 c1b2 g1f3 h4f6 b1d2 b2a1 d2e4 f6g7 f1c4 g8e7 h1f1 d7d5 d1a1 d5c4 f3g5 e7f5 a1c3 e8g8 c3c4 g8h8 g5h7 g7h7',
        },
        {
          cp: 482,
          moves:
            'e7h4 f2g2 h6c1 h2h3 c1b2 g1f3 h4f6 b1d2 b2a1 d2e4 f6g7 f1c4 g8e7 h1f1 d7d5 d1a1 d5c4 f3g5 e7f5 g2h2 e8g8 g4f5 g6f5 h2h1',
        },
      ],
    },
  ])('$name', ({ findings, ...example }) => {
    const [wrong, solution] = linesOf(example);
    expect(says(wrong, solution, findings.map(readFinding))).toBe('Grund nicht sicher');
  });
});

describe('a pawn that would have become a queen', () => {
  test('is no reason if it becomes one anyway, one move later', () => {
    const late = {
      fen: '8/p7/6P1/8/p3K3/2k5/8/8 b - - 0 57',
      last: 'a4a3',
      solution: 'g6g7 a3a2 g7g8q',
      wrong: 'e4f5',
      moves: 'a3a2 g6g7 a2a1q g7g8q a1a5',
    };
    expect(saysAbout(late)).toBe('Grund nicht sicher');
  });

  test('is no reason if another pawn becomes one instead', () => {
    const neighbour = {
      fen: '8/1K6/8/8/P5k1/6pp/6B1/8 w - - 0 56',
      last: 'g2c6',
      solution: 'g3g2 a4a5 g2g1q',
      wrong: 'g4h4',
      moves: 'a4a5 g3g2 c6g2 h3g2 a5a6 g2g1q a6a7 g1b1 b7c7',
    };
    expect(saysAbout(neighbour)).toBe('Grund nicht sicher');
  });

  test('is no reason if the wrong move makes another piece of it', () => {
    const rook = {
      fen: '8/2P5/8/1K6/8/1pk5/8/8 b - - 0 53',
      last: 'c3d2',
      solution: 'c7c8q',
      wrong: 'c7c8r',
      moves: 'b3b2 c8d8 d2c2 d8c8',
    };
    expect(saysAbout(rook)).toBe('Grund nicht sicher');
  });

  test('is no reason if that takes longer than the whole solution', () => {
    const farAway = {
      fen: '8/8/8/p7/P3kP2/3pP3/3K4/8 w - - 0 49',
      last: 'd2c3',
      solution: 'e4e3 f4f5 d3d2 c3c2 e3e2',
      wrong: 'e4f5',
    };
    expect(reasonFor(...linesOf(farAway))).toBe(undefined);
  });

  test('is the reason if the solution ends just before, even if the opponent gets a queen', () => {
    const queenForNothing = {
      fen: '8/8/8/6P1/7K/7p/6k1/8 w - - 1 54',
      last: 'g5g6',
      solution: 'h3h2',
      wrong: 'g2h1',
      moves: 'h4h3 h1g1 g6g7 g1f2 g7g8q f2e3 g8d5 e3f4 h3h4 f4e3 h4g3 e3e2',
      score: { mate: 9 },
    };
    expect(saysAbout(queenForNothing)).toBe('Dein Bauer wäre zur Dame geworden.');
  });

  test('is the reason even if both sides get one in the solution', () => {
    const race = {
      fen: '2K5/7p/3P1pp1/3PpP2/4P1P1/p7/4k1P1/8 b - - 0 46',
      last: 'a3a2',
      solution: 'd6d7 a2a1q d7d8q',
      wrong: 'c8b7',
    };
    expect(reasonFor(...linesOf(race))?.says).toBe('wouldGetThrough');
  });
});

// Sentences that no wrong move in `cases.json` needs.
test.each([
  {
    says: 'wasTooWeak',
    fen: '6k1/2r2R1p/8/7P/5R2/6P1/5P2/2r3K1 w - - 1 31',
    last: 'g1g2',
    solution: 'c7f7',
    wrong: 'c7b7',
  },
  {
    says: 'couldNotTakeBack',
    fen: 'rn2kb1r/pp2qppp/5n2/2p5/2P3b1/2N2NP1/PP1P1P1P/R1BQKB1R w KQkq - 1 8',
    last: 'f1e2',
    solution: 'g4f3',
    wrong: 'b8a6',
  },
  {
    says: 'nobodyCanTakeBack',
    fen: '2kr3r/1pN1b1pp/pq2p3/3n4/3P1B2/1Q6/PP3PPP/2R2RK1 b - - 0 17',
    last: 'b6b3',
    solution: 'c7d5',
    wrong: 'a2b3',
  },
])('a motif can also be the reason: $says', ({ says, ...example }) => {
  expect(reasonFor(...linesOf(example))?.says).toBe(says);
});

describe('is no reason if the wrong move attacks the same', () => {
  test('clearing the way', () => {
    const kingElsewhere = {
      fen: '8/7k/3p2pp/3P4/4Q3/2b5/4K1R1/q7 b - - 3 49',
      last: 'a1b2',
      solution: 'e2f3 b2g2 f3g2',
      wrong: 'e2d1',
    };
    expect(reasonFor(...linesOf(kingElsewhere))).toBe(undefined);
  });

  test('clearing the way with a pawn that becomes another piece', () => {
    const queenInstead = {
      fen: '6r1/1pq1Pk1Q/p4P2/7p/1P1p4/P7/6PP/5K2 b - - 2 43',
      last: 'f7f6',
      solution: 'e7e8n g8e8 h7c7',
      wrong: 'e7e8q',
    };
    expect(reasonFor(...linesOf(queenInstead))).toBe(undefined);
  });

  test('a fork from another square', () => {
    const queenElsewhere = {
      fen: 'rn1q1r2/p1pp1ppk/1p6/3Q4/6n1/P3BN2/2P2PPP/R3K2R b KQ - 0 13',
      last: 'b8c6',
      solution: 'd5f5 h7g8 f5g4',
      wrong: 'd5e4',
    };
    expect(reasonFor(...linesOf(queenElsewhere))).toBe(undefined);
  });

  test('a discovered check that attacks the same queen', () => {
    const knightElsewhere = {
      fen: 'r2q1r2/pb1p2p1/1pn1p1k1/3nPpN1/3p1B2/P1P3Q1/2P2PPP/R4RK1 b - - 1 15',
      last: 'd5f4',
      solution: 'g5e6 g6f7 e6d8 c6d8 g3f4',
      wrong: 'g5f7',
    };
    expect(reasonFor(...linesOf(knightElsewhere))).toBe(undefined);
  });

  test('a fork with the other rook', () => {
    const otherRook = {
      fen: '1r1r2k1/p4ppp/R1p1pn2/8/8/4BB2/2q2PPP/Q5KR w - - 0 20',
      last: 'h2h3',
      solution: 'b8b1 g1h2 b1a1',
      wrong: 'd8d1',
    };
    expect(reasonFor(...linesOf(otherRook))).toBe(undefined);
  });

  test('a fork with another one of the two rooks', () => {
    const bishopElsewhere = {
      fen: '1r1q1rk1/1p3pbp/p1nB2p1/2pN4/P1P1N3/1P4P1/5P1P/3Q1BK1 b - - 0 20',
      last: 'c6d4',
      solution: 'd6c7 d8c7 d5c7',
      wrong: 'd6e7',
    };
    expect(reasonFor(...linesOf(bishopElsewhere))).toBe(undefined);
  });

  test('a fork with a knight that was a pawn before', () => {
    const newKnight = {
      fen: '6k1/p1p1P2p/3r1qp1/5p2/2B1bN2/8/2P5/2K3R1 b - - 0 30',
      last: 'g8g7',
      solution: 'f4h5 g7h6 h5f6',
      wrong: 'e7e8n',
    };
    expect(reasonFor(...linesOf(newKnight))).toBe(undefined);
  });

  test('a skewer with the other rook', () => {
    const otherRook = {
      fen: 'r4rk1/ppp3pp/4p1n1/8/2N5/6Q1/PPP2qPP/2KR3R w - - 0 17',
      last: 'g3c7',
      solution: 'a8c8 c7b7 c8c4',
      wrong: 'f8c8',
    };
    expect(reasonFor(...linesOf(otherRook))).toBe(undefined);
  });

  test('a skewer with the queen instead of the rook', () => {
    const queenInstead = {
      fen: '2r2rkQ/1p2q3/p3ppp1/1b1p4/8/P1P4R/2P2PPP/R5K1 b - - 1 25',
      last: 'g8f7',
      solution: 'h3h7 f7e8 h7e7',
      wrong: 'h8g7',
    };
    expect(reasonFor(...linesOf(queenInstead))).toBe(undefined);
  });

  test('a discovered check that attacks the other knight', () => {
    const knightElsewhere = {
      fen: '3k1b1r/1pBbpppp/p4n2/8/1n6/2N1P3/PP2BPPP/2R1K2R b K - 0 14',
      last: 'd8c7',
      solution: 'c3d5 c7b8 d5b4',
      wrong: 'c3e4',
    };
    expect(reasonFor(...linesOf(knightElsewhere))).toBe(undefined);
  });
});

test('a fork is still the reason if the wrong move attacks the same with another piece', () => {
  const rookOrKnight = {
    fen: '1k1r4/ppp5/5p1p/3p4/1n3P2/1P3B2/P4RPP/1K2r1NR w - - 1 28',
    last: 'b1b2',
    solution: 'b4d3 b2c3 d3f2',
    wrong: 'e1e2',
  };
  expect(reasonFor(...linesOf(rookOrKnight))?.says).toBe('wouldAttackBoth');
});

test('a discovered attack is still the reason if another piece clears the way for the other rook', () => {
  const bishopInsteadOfKnight = {
    fen: 'r1b1k2r/ppp2ppp/2p4n/8/4P3/2Q2P2/P1P2KPP/RNq2B1R b kq - 3 11',
    last: 'c8e6',
    solution: 'b1d2 c1a1 c3a1',
    wrong: 'f1e2',
  };
  expect(reasonFor(...linesOf(bishopInsteadOfKnight))?.says).toBe('wouldClearTheWay');
});

test('a fork is still the reason if the piece that it takes stands between the same two', () => {
  const rookOnTheSameSquare = {
    fen: '1rbqr1k1/p4Q2/3b2p1/2pB3p/8/1P4P1/P1P2P2/4R1K1 b - - 0 24',
    last: 'g8h8',
    solution: 'e1e8 d8e8 f7e8',
    wrong: 'f7f6',
  };
  expect(reasonFor(...linesOf(rookOnTheSameSquare))?.says).toBe('wouldAttackBoth');
});

test('a skewer is still the reason if the wrong move attacks the piece behind the king', () => {
  const rookFromTheSide = {
    fen: '4R3/1p6/2pk1pp1/p2r3p/5K1P/6P1/PP3P2/8 b - - 9 34',
    last: 'd5d2',
    solution: 'e8d8 d6e6 d8d2',
    wrong: 'e8e2',
  };
  expect(reasonFor(...linesOf(rookFromTheSide))?.says).toBe('wouldHaveToMove');
});

test('a fork of two rooks is still the reason if the wrong move only attacks one of them', () => {
  const oneRook = {
    fen: '2kr1bnr/pppq1ppp/2n1p3/6N1/2Q5/1PN1P3/P2P1PPP/R1B1K2R b KQ - 2 9',
    last: 'f8e7',
    solution: 'g5f7 d8f8 f7h8',
    wrong: 'g5e6',
  };
  expect(reasonFor(...linesOf(oneRook))?.says).toBe('attacksTwo');
});

test('a discovered attack is still the reason if the other bishop was attacked all along', () => {
  const pawnElsewhere = {
    fen: 'r4rk1/ppp2pp1/1b1p4/6B1/4q1pn/7P/PP2BPP1/2RQ1RK1 w - - 0 19',
    last: 'g5h4',
    solution: 'g4h3 g2h3 e4h4',
    wrong: 'f7f6',
  };
  expect(reasonFor(...linesOf(pawnElsewhere))?.says).toBe('wouldClearTheWay');
});

test('a discovered attack is still the reason if the piece in front attacks a rook itself', () => {
  const bishopElsewhere = {
    fen: '3r1rk1/pp3pb1/7p/2p3p1/1nP5/1P1B1PB1/P2R1P1P/3R2K1 b - - 2 21',
    last: 'g7c3',
    solution: 'd3h7 g8h7 d2d8 f8d8 d1d8',
    wrong: 'g3d6',
  };
  expect(reasonFor(...linesOf(bishopElsewhere))?.says).toBe('wouldClearTheWay');
});

test('a skewer is still the reason if only a pawn stands in front of the rook', () => {
  const queenFromBelow = {
    fen: 'r2q1b1r/2p2pp1/p1Qp1k1p/3P4/8/6P1/PP3PP1/RNB2K2 b - - 0 20',
    last: 'g7g5',
    solution: 'c6c3 f6g6 c3h8 f8g7 h8d8',
    wrong: 'c6a4',
  };
  expect(reasonFor(...linesOf(queenFromBelow))?.says).toBe('wouldHaveToMove');
});

test('a skewer is still the reason if only a pawn stands behind the king', () => {
  const queenFromTheSide = {
    fen: 'r2q1b1r/2p2pp1/p1Qp1k1p/3P4/8/6P1/PP3PP1/RNB2K2 b - - 0 20',
    last: 'g7g5',
    solution: 'c6c3 f6g6 c3h8 f8g7 h8d8',
    wrong: 'c6d6',
  };
  expect(reasonFor(...linesOf(queenFromTheSide))?.says).toBe('wouldHaveToMove');
});

test('a discovered check is still the reason if only the better move attacks the queen', () => {
  const rookElsewhere = {
    fen: '5rk1/pp2ppB1/6p1/3P1qPp/1n5P/1P3P2/P1rQ4/1K1R2NR w - - 0 21',
    last: 'd2b4',
    solution: 'c2c4 b1a1 c4b4',
    wrong: 'c2h2',
    moves: 'b4e4 h2h1 e4f5 g6f5 g7f8 g8f8 b1c2 h1h4 g1e2 f8g7 c2d2 f7f6',
  };
  expect(saysAbout(rookElsewhere)).toBe(
    'Abzug: Deine Dame gibt Schach, so fällt die gegnerische Dame.',
  );
});

test('a mate in more than five moves is too far away', () => {
  const mateInSix = {
    fen: 'r1bQ2k1/1p2bppp/p1n3q1/6r1/8/1P6/PB3PPP/3RR1K1 b - - 5 20',
    last: 'c6d8',
    solution: 'd1d8 e7f8 d8f8 g8f8 b2a3 g5c5 a3c5 g6d6 c5d6 f8g8 e1e8',
    wrong: 'g1f1',
    moves: 'c8e6 g2g3 d8c6 e1e2 e6h3 f1g1 g5d5',
  };
  expect(saysAbout(mateInSix)).toBe('Grund nicht sicher');
});

describe('the opponent gives mate after the wrong move', () => {
  test('at once: then not even a queen matters', () => {
    const queen = {
      fen: '5r2/pkb4p/2p5/Q1P2r2/PP6/6P1/5PP1/2KN4 w - - 1 31',
      last: 'a5c7',
      solution: 'b7c7',
      wrong: 'b7a6',
      moves: 'c7c6',
      score: { mate: 1 },
    };
    expect(saysAbout(queen)).toBe('Grund nicht sicher');
  });

  test('in five moves: then a piece that hangs is not what matters', () => {
    const rook = {
      fen: '7k/6R1/7p/3bNq2/2pPp3/4P2P/2r5/6QK w - - 1 46',
      last: 'e5g6',
      solution: 'h8g7 g6e7 f5g5',
      wrong: 'f5g6',
      moves: 'g1g6 c2c1 h1h2 c1c2 h2g3 c2g2 g3g2 h6h5 g6h6',
      score: { mate: 5 },
    };
    expect(saysAbout(rook)).toBe('Grund nicht sicher');
  });

  test('in eight moves: then a rook that hangs is not what matters either', () => {
    const rook = {
      fen: '8/p4p2/8/8/4k3/P4P1p/1KPR3r/8 b - - 0 36',
      last: 'e4f3',
      solution: 'd2h2',
      wrong: 'b2b1',
      moves: 'h2d2 b1b2 f3e3 b2c3 h3h2 c3b3 h2h1q c2c3 h1b7 b3c4 b7d5 c4b4 d2b2 b4a4 d5b5',
      score: { mate: 8 },
    };
    expect(reasonFor(...linesOf(rook))?.says).toBe('wasUncovered');
    expect(saysAbout(rook)).toBe('Grund nicht sicher');
  });

  test('in six moves: that weighs no more than a queen', () => {
    const queen = {
      fen: '8/4Q3/5qpp/4pk2/6PP/8/8/7K b - - 0 49',
      last: 'f5e4',
      solution: 'e7f6',
      wrong: 'h1h2',
      moves: 'f6e7 h2g3 e4e3 h4h5 e7f6 g3g2 f6f2 g2h3 e3f3 h5g6 f2g3',
      score: { mate: 6 },
    };
    expect(saysAbout(queen)).toBe('Du konntest die ungedeckte Dame schlagen.');
  });

  test('in seven moves, and before that more than a queen is lost: that weighs even more', () => {
    const queens = {
      fen: '1rr5/2Q2pkp/p2RN1p1/4q3/8/7P/P4PP1/2R3K1 b - - 0 27',
      last: 'e5e6',
      solution: 'd6e6 c8c7 c1c7 b8b1 g1h2',
      wrong: 'c1b1',
      moves: 'b8b1 g1h2 e6e5 g2g3 c8c7 h3h4 e5e4 d6g6 h7g6 g3g4 e4f3 h4h5 b1h1',
      score: { mate: 7 },
    };
    expect(reasonFor(...linesOf(queens))?.says).toBe('notTakenBack');
    expect(saysAbout(queens)).toBe('Grund nicht sicher');
  });

  test('in nine moves: that is too far away to matter', () => {
    const rook = {
      fen: '7k/8/5P2/pp6/2r3P1/7P/2R3K1/8 w - - 1 44',
      last: 'c2c4',
      solution: 'b5c4 g2f2 a5a4',
      wrong: 'h8h7',
      moves:
        'c4f4 h7g8 f6f7 g8f8 g4g5 b5b4 g5g6 f8e7 f7f8q e7e6 f8c8 e6e7 c8c7 e7e6 g6g7 b4b3 g7g8q',
      score: { mate: 9 },
    };
    expect(saysAbout(rook)).toBe('Du hast nicht zurückgeschlagen.');
  });
});

describe('the wrong move wins something itself', () => {
  test('a rook for a rook: then it is no reason', () => {
    const otherRook = {
      fen: '2r1r1k1/5p1p/1p1p1qp1/3P4/4R1Q1/3n2P1/P2B1P1P/5RK1 b - - 0 30',
      last: 'e8e4',
      solution: 'g4c8 g8g7 d2c3',
      wrong: 'g4e4',
      moves:
        'd3c5 e4g4 c8a8 d2h6 c5d3 g4e4 d3e5 a2a4 g6g5 f2f4 g5f4 h6f4 h7h5 h2h3 a8a7 e4d4 f6f5 d4b6 a7a4 b6d6',
      score: { cp: -11 },
    };
    expect(reasonFor(...linesOf(otherRook))?.says).toBe('wasUncovered');
    expect(saysAbout(otherRook)).toBe('Grund nicht sicher');
  });

  test('more than the piece that the player could have taken back: then that is no reason', () => {
    const rookInstead = {
      fen: 'rn2k2r/pp3ppp/2p1p1b1/3P4/1b1P4/2B2QN1/Pq3PPP/R3KBNR w KQkq - 2 13',
      last: 'c3b4',
      solution: 'b2b4',
      wrong: 'b2a1',
      moves:
        'f3d1 a1b2 d1b3 b2b3 a2b3 a7a5 b4a3 a5a4 b3b4 c6d5 b4b5 b8d7 h2h4 h7h5 e1d2 a8c8 f1d3 d7b6 g1f3 b6c4 d3c4 c8c4 f3e5',
      score: { cp: -41 },
    };
    expect(reasonFor(...linesOf(rookInstead))?.says).toBe('notTakenBack');
    expect(saysAbout(rookInstead)).toBe('Grund nicht sicher');
  });

  test('two pawns instead of a knight: that is about the same', () => {
    const pawnsForward = {
      fen: '2kr3r/1ppn1pp1/p1q5/4p3/2P4p/1Q1PBN1b/PP3PP1/2R2RK1 w - - 0 18',
      last: 'g2h3',
      solution: 'c6f3',
      wrong: 'f7f5',
      moves:
        'b3d1 g7g5 e3g5 d8g8 g1h2 e5e4 d3e4 f5e4 d1d5 e4f3 d5c6 b7c6 f1g1 g8e8 g5e3 d7e5 b2b3 h8g8 c1d1 a6a5 g1g8 e8g8 d1g1 g8g1 h2g1 c8d7',
      score: { cp: 156 },
    };
    expect(reasonFor(...linesOf(pawnsForward))?.says).toBe('wasUncovered');
    expect(saysAbout(pawnsForward)).toBe('Grund nicht sicher');
  });

  const onePawn = {
    fen: '2kr2r1/1p1n4/p1p1Q3/4P3/2P2P2/P1q5/4B1PP/1RB4K w - - 0 27',
    last: 'c1e3',
    solution: 'c3e3',
    wrong: 'a6a5',
    moves:
      'e6h3 c3a3 h3f3 a5a4 f3f2 a3a2 b1g1 a2b3 e3d4 g8e8 h2h3 c8b8 g1c1 a4a3 h1h2 a3a2 d4a1 d7b6 f4f5',
    score: { cp: 292 },
  };

  test('only a pawn instead of a bishop: then it is still the reason', () => {
    expect(saysAbout(onePawn)).toBe('Du konntest den ungedeckten Läufer schlagen.');
  });

  test('a mate, even a late one: that is worth more than any piece', () => {
    // The engine has not found that in any puzzle yet, so only the moves are real.
    expect(saysAbout({ ...onePawn, score: { mate: -12 } })).toBe('Grund nicht sicher');
  });
});

test('what the player could only see after two more moves is no reason', () => {
  const pinAfterExchange = {
    fen: 'r3r1k1/2p2p2/p1n2Bb1/1p2pq2/3P3Q/1BP2P2/PP4R1/2K5 b - - 4 33',
    last: 'f5f4',
    solution: 'h4f4 e5f4 g2g6',
    wrong: 'g2d2',
    moves: 'f4h4 f6h4 e5d4 d2g2 g8f8 g2h2 f8g7',
  };
  expect(saysAbout(pinAfterExchange)).toBe('Grund nicht sicher');
});

test('a piece that hangs counts even if the opponent has just taken another one', () => {
  const rook = {
    fen: '5Qk1/pp3p1p/n1p3pR/8/4r3/3P4/P1PK4/R7 b - - 0 28',
    last: 'g8f8',
    solution: 'd3e4',
    wrong: 'a1c1',
    moves: 'e4e7 h6h7 f8g8 c1h1 a6c5',
  };
  expect(saysAbout(rook)).toBe('Du konntest den ungedeckten Turm schlagen.');
});

describe('a piece that the player could have taken', () => {
  test('is no reason if the wrong move loses far more', () => {
    const queenForBishop = {
      fen: '8/3b2pk/7p/1p6/1P4PP/3Q3K/q5B1/8 b - - 2 43',
      last: 'h7h8',
      solution: 'd3d7 a2a3 h3h2',
      wrong: 'd3a3',
      moves: 'a2a3 h3h2 a3b4 g2f3 b4d4 h2g2 d4d2',
    };
    expect(saysAbout(queenForBishop)).toBe('Grund nicht sicher');
  });

  test('is the reason if the wrong move loses just as much', () => {
    const queens = {
      fen: '8/4Q3/5qpp/4pk2/6PP/8/8/7K b - - 0 49',
      last: 'f5e4',
      solution: 'e7f6',
      wrong: 'h1h2',
      moves: 'f6e7 h2g3 e4e3 h4h5 e7f6',
    };
    expect(saysAbout(queens)).toBe('Du konntest die ungedeckte Dame schlagen.');
  });

  test('is no reason if the solution gives as much for it', () => {
    const rookForKnight = {
      fen: 'r3r1k1/ppp2pp1/2bp1n1p/8/1q2P2Q/2NB2RP/PPP2PP1/R5K1 b - - 6 17',
      last: 'b4b2',
      solution: 'h4f6 b2a1 g1h2',
      wrong: 'a1b1',
    };
    expect(reasonFor(...linesOf(rookForKnight))).toBe(undefined);
  });

  test('is no reason if the wrong move loses more than the solution wins in the end', () => {
    const rookForQueen = {
      fen: '2rR2k1/6rp/ppq1p3/n1p3Q1/2P3P1/P3P3/7P/R5K1 b - - 1 30',
      last: 'c6e8',
      solution: 'd8e8',
      wrong: 'd8d3',
      moves: 'g7g5 h2h3 a5c4 a3a4 c4e5 d3d1 e8h5 g1g2',
    };
    expect(saysAbout(rookForQueen)).toBe('Grund nicht sicher');
  });

  test('is no reason if the opponent takes more, for as long as the engine looks', () => {
    const queenForRook = {
      fen: 'r3kQ2/2q3p1/p3p1p1/1p1pn2r/8/4P2P/PP4P1/R4RK1 b q - 1 22',
      last: 'e8d7',
      solution: 'f8a8',
      wrong: 'a1d1',
      moves:
        'a8f8 f1f8 h5f5 d1f1 c7c5 f1f5 g6f5 f8g8 c5e3 g1h1 e3c1 h1h2 c1b2 g8g7 d7d6 g7g8 b2a2 h3h4 e5g4 g8g4 f5g4 h2g3 a2b3 g3g4',
    };
    expect(saysAbout(queenForRook)).toBe('Grund nicht sicher');
  });

  test('is no reason if it falls a few moves later', () => {
    const bishop = {
      fen: 'r3r1k1/pQp1Nppp/1n6/8/2N1bb2/1Pq4P/P3BPP1/3RRK2 b - - 8 23',
      last: 'g8h8',
      solution: 'b7e4',
      wrong: 'b7a8',
      moves: 'e8a8 f1g1 f7f5 e2d3 b6c4 d3e4 f5e4 e7d5 c3c2 d5f4 c4e5 d1c1',
    };
    expect(saysAbout(bishop)).toBe('Grund nicht sicher');
  });

  test('is the reason even if it falls in the end, but not before the fourth move', () => {
    const rook = {
      fen: '8/2k3p1/pp1rp1rp/4Qp2/PP1N4/1bP2P2/3RR1PP/2q4K w - - 7 35',
      last: 'e2e1',
      solution: 'c1d2',
      wrong: 'c1e1',
      moves: 'e5e1 b3c4 b4b5 a6b5 d4b5 c4b5 a4b5 d6d2 e1d2 e6e5 d2a2 g6d6 h2h4 e5e4 f3e4 c7b8',
    };
    expect(saysAbout(rook)).toBe('Du konntest den ungedeckten Turm schlagen.');
  });

  test('is the reason even if the opponent takes something on the same square', () => {
    const kingTakesPawn = {
      fen: '8/2p3Q1/2bp4/4p3/4Pkq1/6P1/5K2/8 b - - 0 44',
      last: 'f4e4',
      solution: 'g7g4',
      wrong: 'g7f7',
      moves: 'g4f5 f7f5 e4f5 g3g4 f5g4 f2e3 c6d5 e3d2 g4f3 d2c2',
    };
    expect(saysAbout(kingTakesPawn)).toBe('Du konntest die ungedeckte Dame schlagen.');
  });

  test.each([
    {
      name: 'queens are exchanged after it',
      fen: 'rnb3nr/pp1pqkb1/7p/2pP4/6Q1/2P1B3/PP3PPP/RN2KB1R b KQ - 2 10',
      last: 'd7d6',
      solution: 'g4c8 e7d7 c8d7',
      wrong: 'g4a4',
    },
    {
      name: 'taking it attacks a bigger one, but without a check',
      fen: 'r3k1r1/p2q1p2/b2p4/2pP2b1/4PQpp/1P6/PB1N1PPP/R3R1K1 w q - 1 23',
      last: 'f4f5',
      solution: 'g5d2',
      wrong: 'h4h3',
    },
    {
      name: 'taking it gives check and attacks a bigger one, but that has cover',
      fen: 'r1b3k1/5p1p/p7/1p1p3p/7P/2P2Nq1/PP6/R1QR2K1 w - - 0 25',
      last: 'g1h1',
      solution: 'g3f3',
      wrong: 'g3h4',
    },
  ])('is the reason even if $name', (example) => {
    expect(reasonFor(...linesOf(example))?.says).toBe('wasUncovered');
  });

  test('is no reason if a bigger one falls right after it', () => {
    const queenAfterKnight = {
      fen: 'B3k1nr/2p2ppp/p2p4/1pbNp3/3nP1q1/5N2/PPPP1P2/R1BQ1RK1 w k - 0 14',
      last: 'g1h2',
      solution: 'd4f3 d1f3 g4f3',
      wrong: 'g4h5',
      moves: 'h2g3 g8f6 d5e3 e8d7 f1g1',
    };
    expect(saysAbout(queenAfterKnight)).toBe('Grund nicht sicher');
  });

  test('is no reason if taking it attacks a bigger one and gives check', () => {
    const queenBehindBishop = {
      fen: 'r2q1bk1/5bpp/3p1n1N/2p5/p2pP3/1P1P2Q1/P4PPP/R4RK1 b - - 1 23',
      last: 'g8h8',
      solution: 'h6f7',
      wrong: 'g3h3',
      moves: 'g7h6 b3a4 c5c4 a1b1 f7g6 f2f4',
    };
    expect(saysAbout(queenBehindBishop)).toBe('Grund nicht sicher');
  });
});

test('what the solution wins at once is the reason, even if it wins more later on', () => {
  const rookAndQueen = {
    fen: '8/2P5/3K1p1p/8/5k2/2r5/5p2/7R b - - 0 52',
    last: 'f4f3',
    solution: 'h1h3 f3e4 h3c3 f2f1q c7c8q',
    wrong: 'd6e6',
    moves: 'c3c7 h1h6 f6f5 h6h1 f3g2 h1d1 f5f4',
  };
  expect(saysAbout(rookAndQueen)).toBe('Spieß: Der König muss weichen, dahinter fällt der Turm.');
});

test('nobody has to move a king that another piece can cover as well', () => {
  const bishopInBetween = {
    fen: '4k2r/3b1ppp/4pn2/3p4/P7/2PB4/1q3PPK/1R1QR3 b k - 0 19',
    last: 'b2f2',
    solution: 'b1b8 e8e7 b8h8',
    wrong: 'e1e6',
  };
  expect(reasonFor(...linesOf(bishopInBetween))).toBe(undefined);
});

test('a queen in front of a rook has to move, whatever else could', () => {
  const queenAndRook = {
    fen: '3r2k1/1rp2p2/2p3p1/q6p/7P/R3QP2/2P3P1/2K1R3 b - - 2 26',
    last: 'a5b4',
    solution: 'a3b3 b4h4 b3b7',
    wrong: 'a3a8',
  };
  expect(reasonFor(...linesOf(queenAndRook))?.says).toBe('wouldHaveToMove');
});

test('two looks only agree if they say the same', () => {
  const fork: Missed = {
    kind: 'winning',
    says: 'wouldAttackBoth',
    pieces: ['knight', 'king', 'rook'],
    marks: [{ kind: 'circle', square: 6 }],
    about: 6,
    wins: 5,
  };
  const again: Missed = { ...fork, marks: [], wins: 3 };
  expect(agreed([fork, again]), 'how much it is, nobody reads').toBe(again);
  const others: (Missed | undefined)[] = [
    { ...fork, says: 'gainsTime' },
    { ...fork, pieces: ['knight', 'king', 'queen'] },
    { ...fork, about: 7 },
    undefined,
  ];
  for (const other of others) {
    expect(agreed([fork, other])).toBeUndefined();
    expect(agreed([other, fork])).toBeUndefined();
  }
});

describe('taking back', () => {
  test('is no reason if it is only a pawn, because then something bigger is behind it', () => {
    const pawnBecomesQueen = {
      fen: '4k3/8/8/7K/5p1P/4p3/5PP1/8 w - - 0 55',
      last: 'f2e3',
      solution: 'f4e3',
      wrong: 'e8e7',
    };
    expect(reasonFor(...linesOf(pawnBecomesQueen))).toBe(undefined);
  });

  test('is no reason if it only exchanges pieces', () => {
    const bishops = {
      fen: '8/3b4/1p3k2/p4P2/5P2/3BK3/P7/8 b - - 0 43',
      last: 'd7f5',
      solution: 'd3f5 f6f5 a2a4',
      wrong: 'e3d4',
      moves: 'f5d7 d3e4 d7e6',
    };
    expect(saysAbout(bishops)).toBe('Grund nicht sicher');
  });

  test('is no reason if the wrong move takes back as well, but with another piece', () => {
    const queenOrRook = {
      fen: '3r1rk1/pp3p1p/2p1bP1Q/4q3/3b4/3P2P1/PP4PP/R4R1K b - - 2 20',
      last: 'e5f6',
      solution: 'f1f6 d4f6 h6f6',
      wrong: 'h6f6',
    };
    expect(reasonFor(...linesOf(queenOrRook))).toBe(undefined);
  });

  test('is the reason even if a pawn more falls than the piece is worth', () => {
    const queens = {
      fen: 'r7/pp4bk/2p4p/q4b1n/3pQ2B/2P1PN2/PP3PPP/1K1R3R w - - 3 20',
      last: 'e4f5',
      solution: 'a5f5',
      wrong: 'h7h8',
      moves: 'f5a5 c6c5 c3d4 b7b6 a5b5 a8c8 a2a3 g7f6 h1e1',
    };
    expect(saysAbout(queens)).toBe('Du hast nicht zurückgeschlagen.');
  });

  test('is no reason if the player loses something worth more', () => {
    const queenForRook = {
      fen: '2r3k1/pp1b2pp/4p3/3p2q1/1P1P4/P1N1PRn1/3Q1RPr/5BK1 w - - 0 24',
      last: 'f3g3',
      solution: 'g5g3',
      wrong: 'g5f4',
      moves: 'f2f4 h2h5 f1e2 h5h6 e3e4 a7a5',
    };
    expect(saysAbout(queenForRook)).toBe('Grund nicht sicher');
  });

  test('is no reason if something bigger falls right after it', () => {
    const rookAfterBishop = {
      fen: '2Q1k2r/pp1b1pp1/1q2p2p/3pPn2/1P3B2/P4N2/5PPP/2R2RK1 b k - 0 17',
      last: 'd7c8',
      solution: 'c1c8 e8d7 c8h8',
      wrong: 'f4e3',
    };
    expect(reasonFor(...linesOf(rookAfterBishop))).toBe(undefined);
  });
});
