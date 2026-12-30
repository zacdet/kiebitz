import type { Chess } from 'chessops/chess';
import { INITIAL_FEN } from 'chessops/fen';
import type { Color, NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import type { Line } from '../board/line';
import type { ComparingEngine, Finding, SharedEngine } from '../engine/engine';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { shortId, versionOf, type BeginningHere, type Entry, type RecordedEntry } from './entry';
import { evaluationOf } from './evaluation';
import { Game } from './game';
import { OPPONENTS_VERSION } from './opponents';
import { readGame, type ReadableGame } from './pgn';
import { inFile } from './pgn.test-support';
import { entriesFrom } from './read-in';

export const move = (uci: string) => parseUci(uci) as NormalMove;

/** A game that has just begun. */
export const begin = (player: Color, more: Partial<BeginningHere> = {}): Game =>
  Game.begin({
    player,
    opponent: { number: 1, version: 0 },
    engine: '19.0.2',
    start: INITIAL_FEN,
    lot: 'a',
    halts: false,
    strength: 1500,
    ...more,
  });

/**
 * An engine that finds these best moves. An opponent never asks it for anything else. In the
 * background, it finds nothing at all if nobody says what.
 */
export const engineThat = (
  bestMoves: ComparingEngine['bestMoves'],
  inBackground: ComparingEngine['bestMoves'] = async () => [],
): SharedEngine => ({
  ...comparing(bestMoves),
  inBackground: comparing(inBackground),
  worked: 0,
  unload: () => {},
});

const comparing = (bestMoves: ComparingEngine['bestMoves']): ComparingEngine => ({
  search: () => Promise.reject(new Error('An opponent only asks for the best moves')),
  bestMoves,
});

/** An engine that says the same about a position whoever asks, also in the background. */
export function engineThatSearches(search: ComparingEngine['search']): SharedEngine {
  const comparing: ComparingEngine = {
    search,
    async bestMoves(asks, _, nodes) {
      const found = await search('position' in asks ? (asks as Line).position : asks, nodes);
      return found ? [found] : [];
    },
  };
  return { ...comparing, inBackground: comparing, worked: 0, unload: () => {} };
}

/** Every move that is possible, the way chess programs write it, but without a new piece. */
export const allMoves = (position: Chess): string[] =>
  [...position.allDests()].flatMap(([from, squares]) =>
    [...squares].map((to) => makeUci({ from, to })),
  );

/** Both sides make their moves, like "e2e4 e7e5". Each of them takes a second. */
export function play(game: Game, moves: string): Game {
  return moves.split(' ').reduce((before, uci) => {
    const after = before.play(move(uci), 1000);
    if (after === before) throw new Error(`${uci} is not possible`);
    return after;
  }, game);
}

export const read = (written?: WrittenFinding): Finding | undefined =>
  written && readFinding(written);

/** The engine has looked at the last move of the game, and found this before and after it. */
export const looked = (
  game: Game,
  before: WrittenFinding,
  after: WrittenFinding | undefined,
  nodes = 1_000_000,
): Game => game.note(evaluationOf(game.line, { before: read(before)!, after: read(after) }, nodes));

/** The same after White has just put a knight onto g5, where the queen on d8 can take it. */
export const lookedAtKnight = (game: Game): Game =>
  looked(game, { cp: 30, moves: 'f1b5 a7a6' }, { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' });

/** White loses as fast as possible. */
export const foolsMate = 'f2f3 e7e5 g2g4 d8h4';

/** A game that counts for the Elo, against this opponent. The player has won or lost it. */
export const finished = (number: number, isWon: boolean, version = OPPONENTS_VERSION): Game =>
  play(begin(isWon ? 'black' : 'white', { opponent: { number, version } }), foolsMate);

/** What is kept of a game from a file, for somebody who has played this side. */
export const readIn = (file: string, player: Color, strength = 1500) =>
  entriesFrom(readGame(file) as ReadableGame, player, strength);

/** A game from a file in which White lets a knight be taken twice, and what the engine finds there. */
export function knightHangsTwice(movesBefore = '') {
  const openedAs = (player: Color, moves = 'Nf3 e5 Ng5 h6 e4 0-1') =>
    readIn(inFile({}, movesBefore + moves), player);
  const [first, second] = [openedAs('white', 'Nf3 e5 Ng5 0-1'), openedAs('white')].map(Game.of);
  const evaluations = [
    looked(first!, { cp: 30, moves: 'e2e4' }, { cp: 420, moves: 'd8g5' }),
    looked(second!, { cp: 30, moves: 'g5f3' }, { cp: 420, moves: 'h6g5' }),
  ].map(({ entries }) => entries.at(-1)!);
  return { openedAs, evaluations };
}

/** The entries of a game the way they come out of the storage, one second after the other. */
export function kept(game: string, entries: readonly Entry[], from = 0): RecordedEntry[] {
  // Like this, they lose whatever only the app itself could know.
  const written: Entry[] = JSON.parse(JSON.stringify(entries));
  const id = (i: number) => `${i} of ${game}`;
  return written.map((entry, i) => {
    const link = i > 0 && { after: shortId(id(i - 1)) };
    const time = from + i * 1000;
    return { ...entry, ...link, version: versionOf(entry), id: id(i), game, time } as RecordedEntry;
  });
}
