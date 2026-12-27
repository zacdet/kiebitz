import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const strategy = {
  space: {
    fen: 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2',
    source: 'opening',
    steps: [
      {
        marks: 'f6e4',
        text: {
          de: 'Sein Springer greift deinen Bauern in der Mitte an.',
          en: 'The knight attacks your pawn in the middle.',
        },
      },
      {
        move: 'e4e5',
        marks: 'e5f6',
        text: {
          de: 'Der Bauer geht vor und greift selbst an.',
          en: 'The pawn moves up and attacks the knight instead.',
        },
      },
      {
        move: 'f6d5',
        marks: 'd5',
        text: {
          de: 'Der Springer muss ausweichen.',
          en: 'The knight has to move away.',
        },
      },
      {
        move: 'c2c4',
        marks: 'c4d5',
        text: {
          de: 'Der nächste Bauer jagt ihn weiter.',
          en: 'The next pawn chases it on.',
        },
      },
      {
        move: 'd5b6',
        marks: 'b6',
        text: {
          de: 'Schon wieder muss er ziehen.',
          en: 'It has to move again.',
        },
      },
      {
        move: 'd2d4',
        marks: 'c4 d4 e5',
        text: {
          de: 'Deine Bauern haben jetzt die Mitte. Dahinter ist viel Platz.',
          en: 'Your pawns now hold the centre. Behind them is plenty of room.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welcher Bauernzug nimmt deinem Gegner Platz weg?',
      en: 'Ask yourself: which pawn move takes space from your opponent?',
    },
  },
  development: {
    fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3',
    source: 'opening',
    steps: [
      {
        marks: 'd5',
        text: {
          de: 'Seine Dame steht schon früh in der Mitte.',
          en: 'The queen is out in the middle early.',
        },
      },
      {
        move: 'b1c3',
        marks: 'c3d5',
        text: {
          de: 'Dein Springer kommt heraus und greift sie an.',
          en: 'Your knight comes out and attacks it.',
        },
      },
      {
        move: 'd5a5',
        marks: 'a5',
        text: {
          de: 'Sie muss noch einmal ziehen. Das kostet Zeit.',
          en: 'It has to move once more. That costs time.',
        },
      },
      {
        move: 'g1f3',
        marks: 'c3 f3',
        text: {
          de: 'Du nutzt die Zeit: Schon der zweite Springer ist draußen.',
          en: 'You use the time: your second knight is out already.',
        },
      },
      {
        move: 'g8f6',
        marks: 'f6',
        text: {
          de: 'Dein Gegner bringt erst jetzt seinen ersten.',
          en: 'Only now does your opponent bring out the first one.',
        },
      },
      {
        move: 'd2d4',
        marks: 'c1g5 f1c4',
        text: {
          de: 'Dein Bauer macht dem Läufer Platz. Bald sind alle draußen.',
          en: 'Your pawn makes room for the bishop. Soon everyone is out.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welche deiner Figuren steht noch auf ihrem Startfeld?',
      en: 'Ask yourself: which of your pieces is still where it started?',
    },
  },
  coordination: {
    fen: '2r3k1/2p2ppp/p5b1/8/1P6/P1N5/5PPP/2R3K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'c1c7 c3',
        text: {
          de: 'Dein Springer steht deinem eigenen Turm im Weg.',
          en: 'Your knight stands in the way of your own rook.',
        },
      },
      {
        move: 'c3d5',
        marks: 'c1c7 d5c7',
        text: {
          de: 'Ein Zug hilft beiden: Jetzt greifen zwei denselben Bauern an.',
          en: 'One move helps both: now two pieces attack the same pawn.',
        },
      },
      {
        move: 'g8f8',
        marks: 'c8c7',
        text: {
          de: 'Nur ein Turm deckt den Bauern. Der König ist zu weit weg.',
          en: 'Only one rook protects the pawn. The king is too far away.',
        },
      },
      {
        move: 'd5c7',
        marks: 'c7 c1c7',
        text: {
          de: 'Der Bauer gehört dir. Dein Turm passt auf den Springer auf.',
          en: 'The pawn is yours. Your rook looks after the knight.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welche deiner Figuren hilft den anderen noch nicht?',
      en: 'Ask yourself: which piece is not helping the others yet?',
    },
  },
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
    ],
    question: {
      de: 'Frag dich: Welches Feld braucht dein Gegner? Nimm es ihm weg.',
      en: 'Ask yourself: which square does the enemy need? Take it away.',
    },
  },
  trading: {
    fen: '2r3k1/p4ppp/8/4p3/3nP3/P5P1/1P3PKP/3R2N1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'd4 d1d4',
        text: {
          de: 'Sein Springer steht stark in der Mitte und bremst deinen Turm.',
          en: 'The knight stands strong in the middle and blocks your rook.',
        },
      },
      {
        move: 'g1f3',
        marks: 'f3d4',
        text: {
          de: 'Also bietest du deinen zum Tausch an.',
          en: 'So you offer yours in exchange.',
        },
      },
      {
        move: 'd4f3',
        marks: 'f3',
        text: {
          de: 'Dein Gegner tauscht.',
          en: 'Your opponent trades.',
        },
      },
      {
        move: 'g2f3',
        marks: 'd1d7',
        text: {
          de: 'Der starke Springer ist weg, und dein Turm hat freie Bahn.',
          en: 'The strong knight is gone, and your rook has a clear path.',
        },
      },
    ],
    question: {
      de: 'Frag dich vor jedem Tausch: Wer gibt die bessere Figur her?',
      en: 'Before every trade, ask yourself: who gives up the better piece?',
    },
  },
  kingSafety: {
    fen: 'r2qr1k1/ppp2ppp/2n5/5b2/3P4/5N2/PPP1BPPP/R2QK2R w KQ - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'e8e2 e1',
        text: {
          de: 'Sein Turm zielt auf deinen König. Nur dein Läufer steht im Weg.',
          en: 'The rook aims at your king. Only a bishop stands between.',
        },
      },
      {
        move: 'e1g1',
        marks: 'g1',
        text: {
          de: 'Also bringst du den König in Sicherheit: Du rochierst.',
          en: 'So you bring the king to safety: you castle.',
        },
      },
      {
        move: 'd8e7',
        marks: 'e7e2',
        text: {
          de: 'Jetzt greift auch die Dame deinen Läufer an.',
          en: 'Now the queen attacks your bishop as well.',
        },
      },
      {
        move: 'e2d3',
        marks: 'g1 d3f5',
        text: {
          de: 'Kein Problem: Er darf wieder ziehen und greift selbst an.',
          en: 'No problem: it may move again and attacks something itself.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welche offene Linie führt zu deinem König?',
      en: 'Ask yourself: which open line leads to your king?',
    },
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
