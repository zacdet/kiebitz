import type { Chess } from 'chessops/chess';
import { INITIAL_FEN } from 'chessops/fen';
import type { Color, NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import type { ComparingEngine, SharedEngine } from '../engine/engine';
import { entryVersion, shortId, type Beginning, type Entry, type RecordedEntry } from './entry';
import { Game } from './game';

export const move = (uci: string) => parseUci(uci) as NormalMove;

/** A game that has just begun. */
export const begin = (player: Color, more: Partial<Beginning> = {}): Game =>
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
});

const comparing = (bestMoves: ComparingEngine['bestMoves']): ComparingEngine => ({
  search: () => Promise.reject(new Error('An opponent only asks for the best moves')),
  bestMoves,
});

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

/** The entries of a game the way they are kept. There are ten seconds between two of them. */
export const kept = (game: Game, { id, from }: { id: string; from: number }): RecordedEntry[] =>
  // Like this, they lose whatever only the app itself could know.
  (JSON.parse(JSON.stringify(game.entries)) as Entry[]).map(
    (entry, i) =>
      ({
        ...entry,
        version: entryVersion,
        id: `${i} of ${id}`,
        game: id,
        time: from + i * 10_000,
        ...(i > 0 && { after: shortId(`${i - 1} of ${id}`) }),
      }) as RecordedEntry,
  );
