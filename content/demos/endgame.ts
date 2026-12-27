import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const endgame = {
  pawnEndgames: {
    fen: '6k1/ppp5/8/PPP5/8/8/7K/8 w - - 0 1',
    source: 'classic',
    steps: [
      {
        marks: 'a7 b7 c7',
        text: {
          de: 'Drei gegen drei. Es sieht so aus, als käme keiner durch.',
          en: 'Three against three. It looks as if nobody gets through.',
        },
      },
      {
        move: 'b5b6',
        marks: 'b6a7 b6c7',
        text: {
          de: 'Der mittlere Bauer opfert sich.',
          en: 'The middle pawn gives itself up.',
        },
      },
      {
        move: 'a7b6',
        marks: 'b6',
        text: {
          de: 'Dein Gegner nimmt ihn.',
          en: 'Your opponent takes it.',
        },
      },
      {
        move: 'c5c6',
        marks: 'c6b7',
        text: {
          de: 'Der nächste lockt auch diesen Bauern weg.',
          en: 'The next one lures this pawn away too.',
        },
      },
      {
        move: 'b7c6',
        marks: 'a5a8',
        text: {
          de: 'Jetzt steht deinem letzten Bauern nichts mehr im Weg.',
          en: 'Now nothing stands in the way of your last pawn.',
        },
      },
      {
        move: 'a5a6',
        marks: 'a6a8',
        text: {
          de: 'Der König ist zu weit weg. Du bekommst eine Dame.',
          en: 'The king is too far away. You get a queen.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welcher Bauer käme durch, wenn die anderen fehlen?',
      en: 'Ask yourself: which pawn gets through once the others are gone?',
    },
  },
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
    ],
    question: {
      de: 'Frag dich: Was steht mit dem gegnerischen König in einer Linie?',
      en: 'Ask yourself: what stands in line with the enemy king?',
    },
  },
  minorPieceEndgames: {
    fen: '8/8/P5P1/5k2/3b4/8/6K1/8 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'a6 g6 d4',
        text: {
          de: 'Zwei Bauern, weit auseinander. Sein Läufer soll beide aufhalten.',
          en: 'Two pawns, far apart. The bishop has to stop them both.',
        },
      },
      {
        move: 'g6g7',
        marks: 'g7g8',
        text: {
          de: 'Der eine läuft los und will zur Dame werden.',
          en: 'One of them runs and wants to become a queen.',
        },
      },
      {
        move: 'd4g7',
        marks: 'g7',
        text: {
          de: 'Der Läufer muss ihn nehmen.',
          en: 'The bishop has to take it.',
        },
      },
      {
        move: 'a6a7',
        marks: 'a7a8 g7',
        text: {
          de: 'Jetzt läuft der andere. Niemand hält ihn mehr auf.',
          en: 'Now the other one runs. Nobody can stop it any more.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welche Figur hat zwei Aufgaben zugleich?',
      en: 'Ask yourself: which piece has two jobs at once?',
    },
  },
  queenEndgames: {
    fen: '8/2q2pkp/2P3p1/8/8/3Q2P1/5P1P/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'c6c8 c7',
        text: {
          de: 'Dein Bauer will zur Dame werden. Seine Dame steht davor.',
          en: 'Your pawn wants to become a queen. The enemy queen blocks it.',
        },
      },
      {
        move: 'd3d7',
        marks: 'd7c7 c6d7',
        text: {
          de: 'Du greifst sie an. Der Bauer deckt deine Dame.',
          en: 'You attack it. The pawn protects your queen.',
        },
      },
      {
        move: 'c7d7',
        marks: 'd7',
        text: {
          de: 'Dein Gegner tauscht die Damen.',
          en: 'Your opponent trades the queens.',
        },
      },
      {
        move: 'c6d7',
        marks: 'd7d8',
        text: {
          de: 'Dein Bauer nimmt zurück und ist fast am Ziel.',
          en: 'Your pawn takes back and is almost there.',
        },
      },
      {
        move: 'g7f6',
        marks: 'f6',
        text: {
          de: 'Sein König kommt zu spät.',
          en: 'The king comes too late.',
        },
      },
      {
        move: 'd7d8q',
        marks: 'd8',
        text: {
          de: 'Eine neue Dame, und gleich mit Schach!',
          en: 'A new queen, and it comes with check!',
        },
      },
    ],
    question: {
      de: 'Frag dich: Wem hilft es, wenn die Damen verschwinden?',
      en: 'Ask yourself: who gains when the queens come off?',
    },
  },
  zugzwang: {
    fen: '4k3/8/3KP3/8/8/8/8/8 w - - 0 1',
    source: 'classic',
    steps: [
      {
        marks: 'e6e8 e8',
        text: {
          de: 'Dein Bauer will ans Ziel. Sein König steht davor.',
          en: 'Your pawn wants to get through. The king blocks the way.',
        },
      },
      {
        move: 'e6e7',
        marks: 'e8f7',
        text: {
          de: 'Du rückst vor. Sein König hat nur noch ein Feld.',
          en: 'You advance. The king has only one square left.',
        },
      },
      {
        move: 'e8f7',
        marks: 'f7',
        text: {
          de: 'Er würde lieber stehen bleiben. Aber er muss ziehen.',
          en: 'The king would rather stay. But it has to move.',
        },
      },
      {
        move: 'd6d7',
        marks: 'd7e8 e7e8',
        text: {
          de: 'Dein König bewacht das letzte Feld.',
          en: 'Your king guards the last square.',
        },
      },
      {
        move: 'f7g7',
        marks: 'e7e8',
        text: {
          de: 'Dein Gegner kann nichts mehr tun.',
          en: 'There is nothing left your opponent can do.',
        },
      },
      {
        move: 'e7e8q',
        marks: 'e8',
        text: {
          de: 'Aus dem Bauern wird eine Dame.',
          en: 'The pawn becomes a queen.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Wer möchte hier am liebsten gar nicht ziehen?',
      en: 'Ask yourself: who would rather not move at all?',
    },
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
