import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';

export const tactics = {
  punish: {
    fen: '2r3k1/pp3ppp/8/4n3/8/1N5P/P1P2PP1/5RK1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'e5',
        text: {
          de: 'Sein Springer steht in der Mitte. Niemand deckt ihn.',
          en: 'The knight stands in the middle. Nothing protects it.',
        },
      },
      {
        move: 'f1e1',
        marks: 'e1e5',
        text: {
          de: 'Du greifst ihn mit dem Turm an.',
          en: 'You attack it with your rook.',
        },
      },
      {
        move: 'c8c2',
        marks: 'c2',
        text: {
          de: 'Dein Gegner übersieht das und schnappt sich einen Bauern.',
          en: 'Your opponent misses that and grabs a pawn.',
        },
      },
      {
        move: 'e1e5',
        marks: 'e5',
        text: {
          de: 'Also nimmst du den Springer. Er ist viel mehr wert.',
          en: 'So you take the knight. It is worth much more.',
        },
      },
    ],
    question: {
      de: 'Frag dich nach jedem Zug: Was steht jetzt ohne Schutz?',
      en: 'After every move, ask yourself: what is unprotected now?',
    },
  },
  doubleAttack: {
    fen: '6k1/p4ppp/1pq5/3N4/8/8/PP3PPP/3R2K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'g8 c6',
        text: {
          de: 'König und Dame: Kann eine Figur beide zugleich angreifen?',
          en: 'King and queen: can one piece attack both at once?',
        },
      },
      {
        move: 'd5e7',
        marks: 'e7g8 e7c6',
        text: {
          de: 'Ja! Der Springer gibt Schach und greift die Dame an.',
          en: 'Yes! The knight gives check and attacks the queen.',
        },
      },
      {
        move: 'g8f8',
        marks: 'e7c6',
        text: {
          de: 'Der König muss weg. Für die Dame bleibt keine Zeit.',
          en: 'The king has to move. There is no time for the queen.',
        },
      },
      {
        move: 'e7c6',
        marks: 'c6',
        text: {
          de: 'Die Dame gehört dir.',
          en: 'The queen is yours.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Von wo aus greifst du zwei Ziele zugleich an?',
      en: 'Ask yourself: from where can you attack two things at once?',
    },
  },
  pinAndSkewer: {
    fen: '6k1/pp4pp/8/3q4/8/1P6/P4PPP/2B2BK1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'd5 g8',
        text: {
          de: 'Seine Dame und sein König stehen auf einer Linie.',
          en: 'The queen and the king stand on one line.',
        },
      },
      {
        move: 'f1c4',
        marks: 'c4g8',
        text: {
          de: 'Dein Läufer greift die Dame an. Dahinter steht der König.',
          en: 'Your bishop attacks the queen. Behind it stands the king.',
        },
      },
      {
        move: 'd5c4',
        marks: 'c4',
        text: {
          de: 'Sie darf nicht zur Seite. So nimmt sie den Läufer.',
          en: 'It may not step aside. So it takes the bishop.',
        },
      },
      {
        move: 'b3c4',
        marks: 'c4',
        text: {
          de: 'Dein Bauer nimmt zurück: eine Dame für einen Läufer!',
          en: 'Your pawn takes back: a queen for a bishop!',
        },
      },
    ],
    question: {
      de: 'Frag dich: Was steht hinter der Figur, die du angreifst?',
      en: 'Ask yourself: what stands behind the piece you attack?',
    },
  },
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
    ],
    question: {
      de: 'Frag dich: Wer deckt was? Und lässt er sich weglocken?',
      en: 'Ask yourself: what protects what? And can you lure it away?',
    },
  },
  sacrifice: {
    fen: '3q1r1k/pp4pp/7N/8/2Q5/8/PP3PPP/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'h6f7 f8f7',
        text: {
          de: 'Dein Springer könnte Schach geben. Aber der Turm passt auf.',
          en: 'Your knight could give check. But the rook guards the square.',
        },
      },
      {
        move: 'c4g8',
        marks: 'g8h8',
        text: {
          de: 'Also gibst du die Dame her: Schach!',
          en: 'So you give up the queen: check!',
        },
      },
      {
        move: 'f8g8',
        marks: 'g8',
        text: {
          de: 'Der Turm muss sie nehmen. Jetzt passt er nicht mehr auf.',
          en: 'The rook has to take it. Now it guards nothing any more.',
        },
      },
      {
        move: 'h6f7',
        marks: 'f7h8',
        text: {
          de: 'Matt! Der König ist von seinen eigenen Figuren eingesperrt.',
          en: 'Checkmate! The king is locked in by its own pieces.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Was bekommst du, wenn du etwas hergibst?',
      en: 'Ask yourself: what do you get if you give something up?',
    },
  },
  matePatterns: {
    fen: '3r2k1/pp3ppp/8/8/8/8/Pr2RPPP/4R1K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'f7 g7 h7',
        text: {
          de: 'Sein König kommt nicht nach vorn. Da stehen die eigenen Bauern.',
          en: 'The king cannot step forward: its own pawns are there.',
        },
      },
      {
        move: 'e2e8',
        marks: 'e8g8 e1e8',
        text: {
          de: 'Dein Turm gibt Schach. Der andere steht hinter ihm.',
          en: 'Your rook gives check. The other one stands behind it.',
        },
      },
      {
        move: 'd8e8',
        marks: 'e1e8',
        text: {
          de: 'Sein Turm muss nehmen.',
          en: 'The other rook has to take.',
        },
      },
      {
        move: 'e1e8',
        marks: 'e8g8 f7 g7 h7',
        text: {
          de: 'Dein zweiter Turm nimmt zurück: Matt!',
          en: 'Your second rook takes back: checkmate!',
        },
      },
    ],
    question: {
      de: 'Frag dich: Wohin kann der gegnerische König noch?',
      en: 'Ask yourself: where can the enemy king still go?',
    },
  },
  kingAttack: {
    fen: 'r4r1k/pp3p1p/5p2/8/8/6R1/PP1Q1PPP/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'g3g7',
        text: {
          de: 'Vor seinem König fehlt ein Bauer. Dein Turm zielt in die Lücke.',
          en: 'The king is missing a pawn. Your rook aims into the gap.',
        },
      },
      {
        move: 'd2h6',
        marks: 'g3g7 h6g7',
        text: {
          de: 'Die Dame hilft mit: Zusammen drohen sie mit Matt.',
          en: 'The queen helps: together they threaten checkmate.',
        },
      },
      {
        move: 'f8g8',
        marks: 'g8g7',
        text: {
          de: 'Schnell passt sein Turm auf das Feld auf.',
          en: 'A rook quickly guards the square.',
        },
      },
      {
        move: 'h6f6',
        marks: 'f6h8',
        text: {
          de: 'Du nimmst noch einen Bauern vor dem König: Schach!',
          en: 'You take another pawn in front of the king: check!',
        },
      },
      {
        move: 'g8g7',
        marks: 'g7',
        text: {
          de: 'Er kann nur noch den Turm davorstellen.',
          en: 'All that is left is to put the rook in between.',
        },
      },
      {
        move: 'f6g7',
        marks: 'g7h8 g3g7',
        text: {
          de: 'Matt! Der Turm deckt deine Dame.',
          en: 'Checkmate! Your rook protects the queen.',
        },
      },
    ],
    question: {
      de: 'Frag dich: Welche Figur kann beim Angriff noch mithelfen?',
      en: 'Ask yourself: which other piece can join the attack?',
    },
  },
  defence: {
    fen: '4r3/ppR2ppk/7p/8/8/8/PP3PPP/6K1 w - - 0 1',
    source: 'own',
    steps: [
      {
        marks: 'c7b7 c7f7',
        text: {
          de: 'Du könntest einen Bauern nehmen. Aber was hat dein Gegner vor?',
          en: 'You could take a pawn. But what does your opponent threaten?',
        },
      },
      {
        marks: 'e8e1 g1',
        text: {
          de: 'Matt: Sein Turm kommt, und dein König kann nicht weg.',
          en: 'Checkmate: the rook comes in, and your king has no way out.',
        },
      },
      {
        move: 'g1f1',
        marks: 'f1e1',
        text: {
          de: 'Also bewacht dein König zuerst das Feld.',
          en: 'So your king guards that square first.',
        },
      },
      {
        move: 'e8b8',
        marks: 'b8b7',
        text: {
          de: 'Jetzt muss dein Gegner selbst verteidigen.',
          en: 'Now your opponent has to defend.',
        },
      },
      {
        move: 'c7f7',
        marks: 'f7',
        text: {
          de: 'Einen Bauern bekommst du trotzdem, und zwar ohne Gefahr.',
          en: 'You still win a pawn, and there is no danger.',
        },
      },
    ],
    question: {
      de: 'Frag dich vor jedem Zug: Was hat dein Gegner vor?',
      en: 'Before every move, ask yourself: what is your opponent up to?',
    },
  },
} satisfies Partial<Record<ExerciseKey, Demo>>;
