import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const opening = {
  openingTactics: {
    fen: 'rnbqkbnr/p3pppp/8/1p6/2pP4/4P3/1P3PPP/RNBQKBNR w KQkq - 0 6',
    source: 'opening',
    steps: [
      {
        marks: 'c4 b5c4',
        text: {
          de: 'Dein Gegner hat einen Bauern gewonnen und will ihn behalten.',
          en: 'Your opponent has won a pawn and wants to keep it.',
        },
      },
      {
        move: 'd1f3',
        marks: 'f3a8',
        text: {
          de: 'Doch dabei ging eine Linie auf: Du greifst den Turm an.',
          en: 'But that opened a line: you attack the rook.',
        },
      },
      {
        move: 'b8c6',
        marks: 'c6',
        text: {
          de: 'Um ihn zu retten, gibt dein Gegner den Springer her.',
          en: 'To save it, your opponent gives up the knight.',
        },
      },
      {
        move: 'f3c6',
        marks: 'c6e8',
        text: {
          de: 'Du nimmst ihn mit Schach.',
          en: 'You take it with check.',
        },
      },
      {
        move: 'c8d7',
        marks: 'c6',
        text: {
          de: 'Der Läufer stoppt das Schach. Du hast einen Springer mehr.',
          en: 'The bishop stops the check. You are a knight up.',
        },
      },
    ],
    question: {
      de: 'Frag dich schon am Anfang: Was hat der letzte Zug geöffnet?',
      en: 'Even at the start, ask yourself: what did the last move open?',
    },
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
