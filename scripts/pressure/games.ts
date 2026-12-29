/**
 * Six games that show whether a line for pressure says more than the curve of the review. What each of
 * them stands for, which moments matter and what there should be to see was written down before
 * anybody had seen the first picture. So it must not change any more, whatever the pictures show.
 */
import { parseSan } from 'chessops/san';
import type { Color, NormalMove } from 'chessops/types';
import { Line } from '../../src/board/line';

/** A game with everything that a picture says about it. Whoever looks at the pictures reads German. */
export interface Example {
  /** The name of its picture. */
  name: string;
  /** What it stands for. */
  title: string;
  origin: string;
  /** Its id at Lichess, if it comes from there. Nobody who has played it is named anywhere. */
  lichess?: string;
  /** What a line for pressure should show in it. */
  expected: string;
  /** What decides whether such a line is of any use. The other games are only there to look at. */
  condition?: Condition;
  moves: string;
  /** Two or three. */
  moments: Moment[];
}

/**
 * What a line has to show in a game: that one side presses, from the position after so many half-moves
 * to that after so many others, or hardly anything in the whole game.
 */
export type Condition = { side: Color; from: number; to: number } | 'quiet';

/** The position after a move that matters, and what this move does. */
export interface Moment {
  ply: number;
  move: string;
  says: string;
}

const LICHESS = 'Aus der offenen Datenbank von Lichess';

export const examples: readonly Example[] = [
  {
    name: 'opera',
    title: 'Angriff bis zum Matt',
    origin: 'Morphy gegen Herzog Karl und Graf Isouard, Paris 1858',
    expected:
      'Weiß greift ohne Pause an und setzt im 17. Zug matt. Der Druck von Weiß soll bis zum Schluss zu sehen sein.',
    moves: `1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6
      9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7
      16. Qb8+ Nxb8 17. Rd8#`,
    moments: [
      {
        ply: 13,
        move: 'Qb3',
        says: 'Weiß greift zwei Bauern zugleich an, einen davon neben dem König.',
      },
      {
        ply: 19,
        move: 'Nxb5',
        says: 'Weiß gibt einen Springer für zwei Bauern und öffnet den Weg zum König.',
      },
      {
        ply: 31,
        move: 'Qb8+',
        says: 'Weiß opfert die Dame, im nächsten Zug ist Schwarz matt.',
      },
    ],
  },
  {
    // Kieseritzky himself wrote that it ended before the mate. Everybody prints it with these last moves.
    name: 'immortal',
    title: 'Angriff mit vielen Opfern',
    origin: 'Anderssen gegen Kieseritzky, London 1851, die „Unsterbliche Partie“',
    expected:
      'Weiß opfert einen Läufer, beide Türme und die Dame und setzt matt. Im 18. Zug fällt die Kurve auf die Mitte zurück, aber der Angriff geht weiter. Das soll die Linie zeigen.',
    moves: `1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5
      9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5
      17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7#`,
    moments: [
      {
        ply: 21,
        move: 'Rg1',
        says: 'Weiß lässt seinen Läufer schlagen und jagt dafür die Dame.',
      },
      {
        ply: 35,
        move: 'Bd6',
        says: 'Weiß lässt beide Türme schlagen, statt sie zu retten.',
      },
      {
        ply: 43,
        move: 'Qf6+',
        says: 'Weiß opfert auch die Dame, im nächsten Zug ist Schwarz matt.',
      },
    ],
  },
  {
    name: 'quiet',
    title: 'Ruhige Partie',
    origin: 'Carlsen gegen Karjakin, Weltmeisterschaft 2016, 12. Partie',
    expected:
      'Beide tauschen ihre Figuren ab, und keiner greift an. Hier darf kaum etwas zu sehen sein.',
    condition: 'quiet',
    moves: `1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. Re1 Nd6 6. Nxe5 Be7 7. Bf1 Nxe5 8. Rxe5 O-O
      9. d4 Bf6 10. Re1 Re8 11. Bf4 Rxe1 12. Qxe1 Ne8 13. c3 d5 14. Bd3 g6 15. Na3 c6 16. Nc2 Ng7
      17. Qd2 Bf5 18. Bxf5 Nxf5 19. Ne3 Nxe3 20. Qxe3 Qe7 21. Qxe7 Bxe7 22. Re1 Bf8 23. Kf1 f6
      24. g4 Kf7 25. h3 Re8 26. Rxe8 Kxe8 27. Ke2 Kd7 28. Kd3 Ke6 29. a4 a6 30. f3 Be7`,
    moments: [
      {
        ply: 8,
        move: 'Nxe4',
        says: 'Schwarz schlägt einen Bauern, Weiß holt ihn sich zwei Züge später zurück.',
      },
      { ply: 41, move: 'Qxe7', says: 'Die Damen verschwinden vom Brett.' },
      { ply: 51, move: 'Rxe8', says: 'Auch die letzten Türme werden getauscht.' },
    ],
  },
  {
    name: 'defence',
    title: 'Zähe Verteidigung, die hält',
    origin: 'Geller gegen Euwe, Kandidatenturnier Zürich 1953',
    expected:
      'Weiß greift vom 15. bis zum 22. Zug den König an, und die Kurve bleibt trotzdem nahe der Mitte. Genau hier muss der Druck von Weiß zu sehen sein.',
    condition: { side: 'white', from: 29, to: 43 },
    moves: `1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 c5 5. a3 Bxc3+ 6. bxc3 b6 7. Bd3 Bb7 8. f3 Nc6
      9. Ne2 O-O 10. O-O Na5 11. e4 Ne8 12. Ng3 cxd4 13. cxd4 Rc8 14. f4 Nxc4 15. f5 f6 16. Rf4 b5
      17. Rh4 Qb6 18. e5 Nxe5 19. fxe6 Nxd3 20. Qxd3 Qxe6 21. Qxh7+ Kf7 22. Bh6 Rh8 23. Qxh8 Rc2
      24. Rc1 Rxg2+ 25. Kf1 Qb3 26. Ke1 Qf3`,
    moments: [
      {
        ply: 29,
        move: 'f5',
        says: 'Weiß schiebt einen Bauern vor und beginnt den Angriff auf den König.',
      },
      {
        ply: 41,
        move: 'Qxh7+',
        says: 'Die Dame schlägt sich bis neben den König durch, aber er entkommt.',
      },
      {
        ply: 44,
        move: 'Rh8',
        says: 'Schwarz opfert einen Turm, lockt damit die Dame weg und schlägt zurück.',
      },
    ],
  },
  {
    // In six of the games in the review, the curve goes from one quarter to the opposite one exactly
    // twice. The shortest is over after 14 moves, this is the next one.
    name: 'turns',
    title: 'Zwei Wendungen',
    origin: LICHESS,
    lichess: 'NLkpiK2H',
    expected:
      'Die Partie kippt zweimal, weil jemand die Dame verliert. Danach soll die Linie so wie die Kurve die Seite wechseln.',
    moves: `1. d4 d5 2. c4 e6 3. Nf3 Nc6 4. Nc3 a6 5. a3 b5 6. cxb5 axb5 7. e3 b4 8. axb4 Rxa1
      9. b5 Nb4 10. Ne5 Na2 11. Nxa2 Rxa2 12. Qb3 Ra1 13. Qc2 f6 14. Nc6 Qd6 15. Bd3 Qxc6 16. bxc6 Ne7
      17. Bb5 f5 18. O-O g5 19. Qb3 f4 20. exf4 gxf4 21. f3 Bh6 22. Qd3 Nf5 23. Ba6 Bxa6 24. Qxa6 Rxa6`,
    moments: [
      {
        ply: 15,
        move: 'axb4',
        says: 'Weiß schlägt einen Bauern und verliert dafür einen Turm.',
      },
      { ply: 30, move: 'Qxc6', says: 'Schwarz gibt die Dame für einen Springer.' },
      {
        ply: 45,
        move: 'Ba6',
        says: 'Weiß stellt den Läufer falsch hin, einen Zug später ist die Dame weg.',
      },
    ],
  },
  {
    // The first game of November 2026 between two players rated below 900 that went on for 25 to 40
    // moves and ended with a mate by whoever had been clearly behind. They were rated 711 and 780.
    name: 'beginners',
    title: 'Zwei Anfänger',
    origin: LICHESS,
    lichess: 'vmYhgaGb',
    expected:
      'Schwarz gewinnt früh eine Figur, jagt später den König und wird am Ende selbst matt gesetzt. Die Kurve liegt lange ganz unten. Die Linie soll zeigen, wann Schwarz wirklich angreift.',
    moves: `1. e4 e5 2. Nf3 Nc6 3. d3 d6 4. Nc3 Nf6 5. Bg5 Be7 6. Be2 Be6 7. O-O O-O 8. Nb5 a6 9. Nc3 d5
      10. exd5 Nxd5 11. Nxd5 Bxg5 12. Ne7+ Qxe7 13. Nxg5 Qxg5 14. Bf3 Rad8 15. Re1 Bd5 16. Bxd5 Rxd5
      17. c4 Rd4 18. Rc1 Re8 19. h4 Qxh4 20. g3 Qh3 21. Qe2 Re6 22. b4 Rh6 23. f4 Qh1+ 24. Kf2 Rh2+
      25. Ke3 Rxe2+ 26. Kxe2 Qh2+ 27. Kf1 Qxg3 28. b5 Nb4 29. Rxe5 Nxd3 30. Re8#`,
    moments: [
      {
        ply: 23,
        move: 'Ne7+',
        says: 'Weiß gibt Schach und verliert dabei einen Springer.',
      },
      {
        ply: 50,
        move: 'Rxe2+',
        says: 'Schwarz hat den König gejagt und gewinnt die Dame für einen Turm.',
      },
      {
        ply: 58,
        move: 'Nxd3',
        says: 'Schwarz übersieht, dass Weiß im nächsten Zug matt setzen kann.',
      },
    ],
  },
];

/** Reads moves as they stand in books, like "1. e4 e5 2. Nf3". No move is on the board yet. */
export const readMoves = (moves: string): Line =>
  moves
    .split(/\s+/)
    .filter((word) => !word.endsWith('.'))
    .reduce((line, san) => {
      const move = parseSan(line.position, san);
      if (!move) throw new Error(`${san} is against the rules after ${line.ply} half-moves`);
      return line.play(move as NormalMove);
    }, Line.fromStart())
    .first();
