import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const strategy = {
  restriction: {
    fen: '4r1k1/pppp1ppp/4p3/7n/3PP3/4B2P/PPP2PP1/4R1K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'h5f6 e3f4 f2g3',
        text: {
          de: 'Der Springer am Rand hat nur ein sicheres Feld.',
          en: 'The knight on the edge has only one safe square.',
        },
      },
      {
        move: 'e4e5',
        marks: 'e5f6',
        text: {
          de: 'Dein Bauer nimmt es ihm weg.',
          en: 'Your pawn takes it away.',
        },
      },
      {
        move: 'g7g6',
        marks: 'h5g7',
        text: {
          de: 'Schnell macht ihm ein Bauer Platz.',
          en: 'A pawn quickly makes room for it.',
        },
      },
      {
        move: 'g2g4',
        marks: 'g4h5',
        text: {
          de: 'Erst jetzt greifst du ihn an.',
          en: 'Only now do you attack it.',
        },
      },
      {
        move: 'h5g7',
        marks: 'g4f5 g4h5',
        text: {
          de: 'Er ist eingesperrt: Jedes Feld ist besetzt oder bewacht.',
          en: 'It is locked in: every square is taken or guarded.',
        },
      },
      {
        marks: 'g7',
        text: {
          de: 'Frag dich: Welches Feld braucht seine Figur? Nimm es ihr.',
          en: 'Ask yourself: which square does that piece need? Take it away.',
        },
      },
    ],
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
