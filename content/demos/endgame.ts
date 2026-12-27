import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const endgame = {
  rookEndgames: {
    fen: 'R7/P4k2/8/8/8/8/r7/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'a7a8',
        text: {
          de: 'Dein Bauer will eine Dame werden. Dein Turm steht im Weg.',
          en: 'Your pawn wants to become a queen. Your rook blocks it.',
        },
      },
      {
        move: 'a8h8',
        marks: 'a7a8',
        text: {
          de: 'Er macht Platz und droht: Gleich wird der Bauer zur Dame.',
          en: 'It makes room and threatens: the pawn becomes a queen.',
        },
      },
      {
        move: 'a2a7',
        text: {
          de: 'Dein Gegner muss den Bauern nehmen.',
          en: 'Your opponent has to take the pawn.',
        },
      },
      {
        move: 'h8h7',
        marks: 'h7f7 a7',
        text: {
          de: 'Schach! Hinter dem König steht sein Turm.',
          en: 'Check! Behind the king stands a rook.',
        },
      },
      {
        move: 'f7g6',
        marks: 'h7a7',
        text: {
          de: 'Der König muss weg, und der Weg ist frei.',
          en: 'The king has to go, and the way is clear.',
        },
      },
      {
        move: 'h7a7',
        marks: 'a7',
        text: {
          de: 'Der Turm gehört dir.',
          en: 'The rook is yours.',
        },
      },
      {
        marks: 'a7',
        text: {
          de: 'Frag dich: Was steht mit seinem König in einer Linie?',
          en: 'Ask yourself: what stands in line with the enemy king?',
        },
      },
    ],
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
