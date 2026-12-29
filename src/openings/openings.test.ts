import { Chess } from 'chessops/chess';
import { INITIAL_FEN, parseFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import { Line } from '../board/line';
import { keyOf, partsOf } from './openings';
import { file, openings, play } from './openings.test-support';

/** Openings that every book has, with the usual moves, and what they are called. */
const known: [moves: string, english: string, german: string][] = [
  ['e4 c5', 'Sicilian Defense', 'Sizilianische Verteidigung'],
  [
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
    'Sicilian Defense: Najdorf Variation',
    'Sizilianische Verteidigung: Najdorf-Variante',
  ],
  [
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6',
    'Sicilian Defense: Dragon Variation',
    'Sizilianische Verteidigung: Drachenvariante',
  ],
  ['e4 e6', 'French Defense', 'Französische Verteidigung'],
  [
    'e4 e6 d4 d5 Nc3 Bb4',
    'French Defense: Winawer Variation',
    'Französische Verteidigung: Winawer-Variante',
  ],
  ['e4 c6', 'Caro-Kann Defense', 'Caro-Kann-Verteidigung'],
  ['e4 d5', 'Scandinavian Defense', 'Skandinavische Verteidigung'],
  ['e4 Nf6', 'Alekhine Defense', 'Aljechin-Verteidigung'],
  ['e4 d6', 'Pirc Defense', 'Pirc-Ufimzew-Verteidigung'],
  ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez', 'Spanische Partie'],
  ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game', 'Italienische Partie'],
  [
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7',
    'Italian Game: Two Knights Defense, Fried Liver Attack',
    'Italienische Partie: Zweispringerspiel im Nachzuge, Fegatello-Variante',
  ],
  ['e4 e5 Nf3 Nc6 d4', 'Scotch Game', 'Schottische Partie'],
  ['e4 e5 Nf3 Nf6', "Petrov's Defense", 'Russische Verteidigung'],
  ['e4 e5 Nf3 d6', 'Philidor Defense', 'Philidor-Verteidigung'],
  ['e4 e5 Nc3', 'Vienna Game', 'Wiener Partie'],
  ['e4 e5 Ke2', 'Bongcloud Attack', 'Bongcloud-Angriff'],
  ['d4 d5 c4', "Queen's Gambit", 'Damengambit'],
  ['d4 d5 c4 dxc4', "Queen's Gambit Accepted", 'Angenommenes Damengambit'],
  ['d4 d5 c4 e6', "Queen's Gambit Declined", 'Abgelehntes Damengambit'],
  ['d4 d5 c4 c6', 'Slav Defense', 'Slawische Verteidigung'],
  ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense', 'Grünfeld-Indische Verteidigung'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense', 'Nimzowitsch-Indische Verteidigung'],
  ['d4 Nf6 c4 e6 Nf3 b6', "Queen's Indian Defense", 'Damenindische Verteidigung'],
  ['d4 f5', 'Dutch Defense', 'Holländische Verteidigung'],
  ['c4', 'English Opening', 'Englische Eröffnung'],
  ['b4', 'Polish Opening', 'Sokolski-Eröffnung'],
  // Of these, not every part has a German name.
  ['e4 e5 f4 exf4', "King's Gambit Accepted", "King's Gambit Accepted"],
  [
    'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5',
    "King's Gambit Accepted: Kieseritzky Gambit",
    "King's Gambit Accepted: Kieseritzky-Gambit",
  ],
  ['d4 d5 Nf3 Nf6 Bf4', "Queen's Pawn Game: London System", "Queen's Pawn Game: Londoner System"],
];

const nameOf = (moves: string) => openings.of(play(moves).steps());

test.each(known)('%s is the %s', (moves, english, german) => {
  const { name } = nameOf(moves)!;
  expect(openings.translate(name, 'en')).toBe(english);
  expect(openings.translate(name, 'de')).toBe(german);
});

test.each([
  ['Nf3 c5 e4 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf Variation'],
  ['Nc3 Nf6 e4 e5', 'Vienna Game: Falkbeer Variation'],
  ['d4 e6 e4 d5 Nc3 Bb4', 'French Defense: Winawer Variation'],
  ['c4 e6 d4 d5', "Queen's Gambit Declined"],
  ['Nf3 Nc6 e4 e5 Bb5', 'Ruy Lopez'],
  ['c4 g6 d4 Bg7 e4 d6 Nc3 Nf6', "King's Indian Defense: Normal Variation"],
  // White loses a move, and then Black does as well.
  ['e3 e6 e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
])('the order of the moves makes no difference: %s', (moves, name) => {
  expect(nameOf(moves)?.name).toBe(name);
});

test('the last position with a name decides', () => {
  // At first this is an Indian Defense, and then the Queen's Gambit Declined after all.
  expect(nameOf('d4 Nf6 c4 e6')?.name).toBe('Indian Defense: Normal Variation');
  const declined = "Queen's Gambit Declined: Normal Defense";
  expect(nameOf('d4 Nf6 c4 e6 Nc3 d5')?.name).toBe(declined);
  // Nobody has a name for what comes after this one.
  const odd = 'e4 e5 Nf3 Nc6 Bb5 h5 Na3 Rh6 Rg1 b6';
  expect(nameOf(odd)?.name).toBe('Ruy Lopez');
});

test('whoever cannot castle any more is not back at the beginning', () => {
  const kings = 'e4 e5 Ke2 Ke7 Ke1 Ke8';
  expect(nameOf('e4 e5')?.name).toBe("King's Pawn Game");
  expect(nameOf(kings)?.name).toBe('Bongcloud Attack');
});

test.each([
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense', 2],
  // It begins with the Zukertort Opening.
  ['Nf3 c5 e4 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense', 3],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4', 'Italian Game', 5],
  // This one is a London System “with Be2”. On the way there, not every position has a name.
  ['d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O', 'London System', 5],
  // That is what it was after the first move as well, but then came an Indian Defense.
  ['d4 Nf6 Nc3 d5', "Queen's Pawn Game", 4],
])('%s is a %s for good after half-move %i', (moves, family, ply) => {
  const { position, lastMove } = play(moves).at(ply);
  const since = { position: keyOf(position), move: lastMove };
  expect(nameOf(moves)).toMatchObject({ family, since });
});

const from = (fen: string) => Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap());

test.each([
  ['a game without a move', '', INITIAL_FEN],
  ['an endgame', 'e4 Kd7 Kd2', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'],
  // White gives a queen ahead. The moves are those of the Italian Game.
  [
    'a game that begins without a queen',
    'e4 e5 Nf3 Nc6 Bc4',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1',
  ],
  [
    'a game in which nobody could ever castle',
    'e4 c5',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
  ],
])('there is no name for %s', (_, moves, start) => {
  expect(openings.of(play(moves, from(start)).steps())).toBeUndefined();
});

test('every name belongs to a position that the rules allow', () => {
  const keys = Object.keys(file.names);
  // As many as the collection has
  expect(keys).toHaveLength(3865);
  for (const key of keys) {
    const position = Chess.fromSetup(parseFen(key).unwrap()).unwrap();
    // Written in any other way, no game would ever find it.
    expect(keyOf(position)).toBe(key);
    expect(openings.of([{ position }])?.name).toBe(file.names[key]);
  }
});

test('every translation belongs to a part of a name', () => {
  const parts = new Set(Object.values(file.names).flatMap(partsOf));
  const translated = Object.keys(file.translations.de!);
  expect(translated.length).toBeGreaterThan(150);
  expect(translated.filter((part) => !parts.has(part))).toEqual([]);
});

test.each([
  // The same word in English does not always mean the same.
  ["Queen's Gambit Declined: Marshall Defense", 'Abgelehntes Damengambit: Marshall-Verteidigung'],
  ['Ruy Lopez: Marshall Attack', 'Spanische Partie: Marshall-Angriff'],
  ['Semi-Slav Defense: Marshall Gambit', 'Halbslawische Verteidigung: Marshall Gambit'],
  ['Semi-Slav Defense: Moscow Variation', 'Halbslawische Verteidigung: Moskauer Variante'],
  ['Sicilian Defense: Moscow Variation', 'Sizilianische Verteidigung: Moscow Variation'],
  // This article is about all openings that begin like it.
  ['Italian Game', 'Italienische Partie'],
  // “Geier (Schach)” is the title of an article.
  ['Vulture Defense', 'Geier'],
  ['London System, with Bd3', 'Londoner System, with Bd3'],
])('in German, %s is called %s', (name, german) => {
  expect(Object.values(file.names)).toContain(name);
  expect(openings.translate(name, 'de')).toBe(german);
  expect(openings.translate(name, 'en')).toBe(name);
});
