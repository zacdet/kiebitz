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
  /** All moves of both sides, written like in the file. At the end, the player resigns. */
  moves: string;
  /** How many of them there are up to the blunder. */
  ply: number;
  /** Why it was wrong: what it loses, or else what they have missed. */
  says: string;
  /** What the engine finds before and after it: at a million positions, and then at two. */
  looks: { before: WrittenFinding; after: WrittenFinding }[];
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
];
