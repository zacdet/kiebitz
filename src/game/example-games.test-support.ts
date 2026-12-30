// For tests: the games in docs/example-games.json, and what the engine finds at the blunder in each.
import type { Color } from 'chessops/types';
import type { WrittenFinding } from '../why/cases.test-support';

/** A whole game from Lichess, with one blunder of which the app is to say why it was wrong. */
export interface ExampleGame {
  /** Its id there. */
  id: string;
  /** The side that has made the blunder. */
  player: Color;
  /** Their Elo there. For somebody that strong, the move has to be a blunder. */
  strength: number;
  /** All moves of both sides, written like in the file. Unless it is over then, the player resigns. */
  moves: string;
  /** How many of them there are up to the blunder. */
  ply: number;
  /** Why it was wrong: what it loses, or else what they have missed. */
  says: string;
  /** What the engine finds before and after it: at a million positions, and then at two. */
  looks: { before: WrittenFinding; after: WrittenFinding }[];
  /** What it finds at a million positions if the opponent moves instead of the player. */
  unmoved?: WrittenFinding;
}

/** They were drawn from the open game database of Lichess (CC0). Nothing in here says who has played. */
export const exampleGames: ExampleGame[] = [
  {
    // A bishop takes a pawn and gives check, and the king could take it.
    id: 'kGnU5uMW',
    player: 'black',
    strength: 1918,
    moves:
      'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 c1d2 a7a6 f1c4 a5b6 g1f3 c8g4 c4f7 e8d8 f7c4 b8c6 ' +
      'c4e2 g4f3 e2f3 c6d4 d2e3 e7e5 c3e2 c7c5 c2c3 f8e7 c3d4 c5d4 e3g5 d8e8 e1g1 a8c8 g5f6 g7f6 ' +
      'e2g3 b6e6 d1a4 e8f8 a1c1 f8g7 c1c8 h8c8 a4b3 e6d6 g3f5',
    ply: 16,
    says: 'Du hast nicht zurückgeschlagen.',
    looks: [
      {
        before: { cp: -248, moves: 'e8f7 f3e5 f7g8 e5g4 b6d4 g4f6 e7f6 d1f3 b8c6 e1c1 d4c4 h1e1' },
        after: { cp: 618, moves: 'h2h3 g4f3 d1f3 e7e6 e1c1 d8e7 f7h5 b8c6 d2e3 b6a5 d4d5 c6b4' },
      },
      {
        before: { cp: -264, moves: 'e8f7 f3e5 f7g8 e5g4 b6d4 g4f6 e7f6 d1f3 b8c6 e1c1 d4c4 d2f4' },
        after: { cp: 604, moves: 'h2h3 g4f5 f7b3 e7e6 e1g1 b8d7 d2e3 h7h6 d4d5 f8c5 f3d4 c5d4' },
      },
    ],
  },
  {
    // A pawn moves up and attacks the queen and a bishop.
    id: 'M95QrY84',
    player: 'black',
    strength: 935,
    moves:
      'e2e4 c7c6 b1c3 d7d5 e4d5 c6d5 d1f3 e7e6 f1b5 b8c6 g1e2 a7a6 b5d3 f8c5 e1g1 g8f6 e2f4 c6e5 ' +
      'f3e2 e5d3 f4d3 c5b6 d3f4 c8d7 c3d5 d7b5 d2d3 f6d5 f4d5 d8d5 f1e1 e8g8 c1e3 b5c6 e3b6 d5g2',
    ply: 32,
    says: 'Gabel: Der gegnerische Bauer greift Dame und Läufer an.',
    looks: [
      {
        before: { cp: 573, moves: 'b5c6 e2e4 d5d7 e4c4 e8g8 c1e3 b6d8 c4d4 d7d4 e3d4 f8e8 d4e3' },
        after: { cp: -18, moves: 'c2c4 d5c6 c4b5 c6b5 c1e3 a8d8 e1d1 d8d5 b2b3 b6c7 a1c1 c7e5' },
      },
      {
        before: { cp: 558, moves: 'b5c6 e2e4 d5d7 e4b4 b6c7 a2a4 d7d5 b4g4 h7h5 g4g5 d5g5 c1g5' },
        after: { cp: -28, moves: 'c2c4 d5d7 c4b5 d7b5 c1e3 a8d8 e3b6 b5b6 a1c1 b6a5 a2a3 d8d4' },
      },
    ],
  },
  {
    // A bishop goes back to the only square that the king could have fled to.
    id: 'fIykiZBb',
    player: 'black',
    strength: 1514,
    moves:
      'd2d4 d7d5 f2f4 e7e6 g1f3 f8d6 e2e3 b8d7 f1d3 f7f5 b1d2 g8f6 e1g1 f6g4 d1e2 g4f6 h2h3 c7c6 ' +
      'f3e5 e8g8 g2g4 f5g4 e5g4 f6g4 e2g4 f8f6 d3h7 g8h7 g4h4 h7g8 d2f3 f6g6 f3g5 d6e7 h4h7 g8f8 ' +
      'h7h8',
    ply: 34,
    says: 'Dein Läufer nimmt deinem König das Fluchtfeld, so wird er matt.',
    looks: [
      {
        before: { cp: 528, moves: 'd7f8 c1d2 c8d7 f1f2 d7e8 f2g2 c6c5 a1f1 d6e7 d4c5 e7c5 f1f3' },
        after: { mate: 2, moves: 'h4h7 g8f8 h7h8' },
      },
      {
        before: { cp: 576, moves: 'd7f6 f1f2 g6h6 h4g3 d8e7 f2g2 c8d7 c1d2 f6h5 g3h4 a8f8 a2a3' },
        after: { mate: 2, moves: 'h4h7 g8f8 h7h8' },
      },
    ],
    unmoved: { cp: 598, moves: 'h4h7 g8f8 h7g6 d8e8 g6h7 d7f6 h7h8 f6g8 e3e4 d5e4 f1f2 e8g6' },
  },
  {
    // A knight goes on the attack, and the bishop behind it takes the queen.
    id: '6Zi1POD6',
    player: 'white',
    strength: 1127,
    moves:
      'e2e4 e7e5 g1f3 b8c6 d2d3 d7d6 g2g3 c8g4 f1g2 g8f6 e1g1 d6d5 f3g5 g4d1 f1d1 d5e4 g5e4 f6e4 ' +
      'g2e4 f8c5 e4f3 c6d4 d1d2 d4f3',
    ply: 13,
    says: 'Deine Dame fällt, weil dein Springer nicht mehr davor steht.',
    looks: [
      {
        before: {
          cp: 65,
          moves:
            'e4d5 d8d5 f1e1 e8c8 h2h3 g4f3 g2f3 d5e6 f3g2 f8c5 b1d2 h8e8 d1f3 e6d5 f3d5 f6d5 c2c3 a7a6 d2b3',
        },
        after: {
          cp: 690,
          moves:
            'g4d1 f1d1 c6d4 b1c3 f8e7 e4d5 e8g8 d5d6 c7d6 g5e4 f6e4 g2e4 f7f5 e4h1 f5f4 c3d5 d4c2 d5e7 d8e7',
        },
      },
      {
        before: {
          cp: 62,
          moves:
            'e4d5 d8d5 f1e1 e8c8 h2h3 g4f3 g2f3 d5d7 f3g2 e5e4 b1c3 e4d3 c1e3 d3d2 e1e2 f8b4 e2d2 d7e6 d1f3 b4c3 d2d8 h8d8 b2c3 d8d5 c3c4 d5f5 f3e2 f5e5 e2d3 g7g6 a1d1',
        },
        after: {
          cp: 700,
          moves: 'g4d1 f1d1 c6d4 b1d2 d4c2 a1b1 c2d4 d2b3 c7c5 b3d4 c5d4 g5f3 f8d6',
        },
      },
    ],
  },
  {
    // The queen and a bishop both attack a pawn that only the king covers.
    id: '0dq9bXZo',
    player: 'black',
    strength: 914,
    moves: 'e2e4 e7e5 g1f3 g7g6 c2c3 f8g7 f1c4 h7h6 d1b3 d7d6 c4f7 e8f8 f7g6 g8f6 b3f7',
    ply: 10,
    says: 'Das drohte schon vorher: Dein Bauer fällt.',
    looks: [
      {
        before: {
          cp: -50,
          moves:
            'd8e7 d2d4 d7d6 e1g1 b8d7 a2a4 g8f6 f1e1 a7a5 b1d2 e8g8 b3c2 b7b6 b2b3 c8b7 c1a3 f6h7 d2f1 h7g5 f3g5 h6g5 a1d1 g5g4 f1e3 e7h4 e3d5 b7d5 c4d5',
        },
        after: {
          cp: 472,
          moves:
            'c4f7 e8f8 f7g6 d8f6 g6h5 f6e6 f3h4 g8e7 d2d3 g7f6 h4f3 b8c6 c1e3 f8g7 h2h3 a7a5 h5g4 e6b3 a2b3 d6d5 b1a3 d5d4 e3d2 e7g6 g2g3 c8g4 h3g4',
        },
      },
      {
        before: {
          cp: -60,
          moves:
            'd8e7 d2d4 d7d6 e1g1 b8d7 a2a4 g8f6 f1e1 e8g8 a4a5 b7b6 a5a6 c7c6 h2h3 f8d8 b1d2 f6e8',
        },
        after: {
          cp: 472,
          moves:
            'c4f7 e8f8 f7g6 d8f6 g6h5 f6e6 f3h4 g8e7 d2d3 g7f6 h4f3 b8c6 c1e3 f8g7 e1g1 a7a5 b1a3 a5a4 b3b5',
        },
      },
    ],
  },
];
