import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const tactics = {
  removeDefender: {
    fen: '3r2k1/ppp2qp1/8/8/2Q5/1P4P1/P4PK1/7R w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'c4f7 g8f7',
        text: {
          de: 'Du greifst seine Dame an. Nur der König deckt sie.',
          en: 'You attack the queen. Only the king protects it.',
        },
      },
      {
        move: 'h1h8',
        marks: 'g8h8',
        text: {
          de: 'Also lockst du den König weg: Schach mit dem Turm!',
          en: 'So you lure the king away: check with the rook!',
        },
      },
      {
        move: 'g8h8',
        marks: 'f7',
        text: {
          de: 'Er muss ihn nehmen. Jetzt deckt niemand mehr die Dame.',
          en: 'The king has to take. Now nothing protects the queen.',
        },
      },
      {
        move: 'c4f7',
        marks: 'f7',
        text: {
          de: 'Du gewinnst die Dame und gibst nur einen Turm.',
          en: 'You win the queen for just a rook.',
        },
      },
      {
        marks: 'f7',
        text: {
          de: 'Frag dich: Wer deckt was? Und lässt er sich weglocken?',
          en: 'Ask yourself: what protects what? And can you lure it away?',
        },
      },
    ],
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
