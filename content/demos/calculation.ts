import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const calculation = {
  longLines: {
    fen: '5n1k/pp1n2Rp/5B2/8/8/8/P1q2PPP/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'f6h8 g7',
        text: {
          de: 'Geht dein Turm zur Seite, gibt dein Läufer Schach.',
          en: 'If your rook steps aside, your bishop gives check.',
        },
      },
      {
        move: 'g7d7',
        marks: 'f6h8 d7',
        text: {
          de: 'Er geht und nimmt dabei gleich einen Springer mit: Schach!',
          en: 'It goes and takes a knight on the way: check!',
        },
      },
      {
        move: 'h8g8',
        marks: 'g8',
        text: {
          de: 'Dem König bleibt nur dieses eine Feld.',
          en: 'The king has only this one square.',
        },
      },
      {
        move: 'd7g7',
        marks: 'g7g8 f6g7',
        text: {
          de: 'Der Turm kommt mit Schach zurück. Dein Läufer deckt ihn.',
          en: 'The rook comes back with check. Your bishop protects it.',
        },
      },
      {
        move: 'g8h8',
        marks: 'h8',
        text: {
          de: 'Wieder gibt es nur einen Zug: zurück in die Ecke.',
          en: 'Again there is only one move: back into the corner.',
        },
      },
      {
        move: 'g7g3',
        marks: 'f6h8 g3g8',
        text: {
          de: 'Wieder Schach, und der Turm bewacht den einzigen Ausweg: Matt!',
          en: 'Check again, and the rook guards the only way out: checkmate!',
        },
      },
    ],
    question: {
      de: 'Frag dich nach jedem Schach: Welche Antwort hat dein Gegner?',
      en: 'After every check, ask yourself: which reply is left?',
    },
  },
  quietMoves: {
    fen: '7k/1R6/8/6K1/8/8/p1p5/8 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'b7b8 h8g7 h8h7',
        text: {
          de: 'Ein Schach liegt nahe. Aber dann läuft sein König einfach weg.',
          en: 'A check is tempting. But then the king simply walks away.',
        },
      },
      {
        move: 'g5g6',
        marks: 'g6g7 g6h7',
        text: {
          de: 'Also rückt dein König leise vor und bewacht beide Felder.',
          en: 'So your king quietly moves up and guards both squares.',
        },
      },
      {
        move: 'c2c1q',
        marks: 'c1',
        text: {
          de: 'Dein Gegner holt sich eine Dame. Zu spät!',
          en: 'Your opponent gets a queen. Too late!',
        },
      },
      {
        move: 'b7b8',
        marks: 'b8h8',
        text: {
          de: 'Erst jetzt kommt das Schach. Der König kann nirgends hin.',
          en: 'Only now comes the check. The king has nowhere to go.',
        },
      },
      {
        move: 'c1c8',
        marks: 'c8',
        text: {
          de: 'Die neue Dame stellt sich davor.',
          en: 'The new queen steps in between.',
        },
      },
      {
        move: 'b8c8',
        marks: 'c8h8 g6g7 g6h7',
        text: {
          de: 'Dein Turm nimmt sie: Matt!',
          en: 'Your rook takes it: checkmate!',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welcher stille Zug droht am meisten?',
      en: 'Ask yourself: which quiet move threatens the most?',
    },
  },
  noHint: {
    fen: 'r3k2r/pp3ppp/4p3/8/3q4/3B4/PP3PPP/3Q1RK1 w kq - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'd1a4 d3b5',
        text: {
          de: 'Kein Hinweis? Dann prüfe zuerst jedes Schach. Hier gibt es zwei.',
          en: 'No hint? Then try every check first. Here there are two.',
        },
      },
      {
        move: 'd3b5',
        marks: 'b5e8 d1d4',
        text: {
          de: 'Dieses Schach macht zugleich deiner Dame den Weg frei.',
          en: 'This check also clears the way for your queen.',
        },
      },
      {
        move: 'e8e7',
        marks: 'd1d4',
        text: {
          de: 'Der König weicht aus. Seine Dame hat keinen Schutz.',
          en: 'The king steps aside. The queen has no protection.',
        },
      },
      {
        move: 'd1d4',
        marks: 'd4',
        text: {
          de: 'Du nimmst sie, ohne etwas herzugeben.',
          en: 'You take it and give up nothing.',
        },
      },
    ],
    question: {
      de: 'Frag dich zuerst: Welches Schach gibt es? Was kannst du nehmen?',
      en: 'First ask yourself: which checks are there? What can you take?',
    },
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
