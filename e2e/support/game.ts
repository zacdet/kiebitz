import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { Line } from '../../src/board/line';
import type { Case } from '../../src/game/cases.test-support';
import { shortId, type Entry, type KeptEntry } from '../../src/game/entry';
import { allMoves, begin, move } from '../../src/game/game.test-support';
import { newId } from '../../src/progress/id';
import { ScreenBoard } from './board';
import type { Player } from './own-puzzles';

/** Whole games of which it is known that the opponent plays them like that. */
export const games: Case[] = JSON.parse(readFileSync('src/game/cases.json', 'utf8'));

/** The easier opponents may make any move, whatever the engine finds. This one makes the best. */
export const sensible = 5;

/** With this one, White loses as fast as possible. */
export const foolsMate = 'f2f3 e7e5 g2g4 d8h4';
/** What it looks like after the first two of these moves, and at the end. */
export const afterTwo = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR';
export const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR';

/** A lot of theirs is the same byte again and again. */
export const byteOf = (lot: string): number => parseInt(lot.slice(0, 2), 16);

/**
 * Runs in the page: the game that begins with the next click has a lot of this byte again and again.
 * Everything else is still drawn by chance. With the same id twice, one of the two would get lost.
 */
export function drawWithNextClick(byte: number): void {
  const click = () => {
    const { getRandomValues } = crypto;
    crypto.getRandomValues = (bytes) => {
      crypto.getRandomValues = getRandomValues;
      return (bytes as unknown as Uint8Array).fill(byte) as never;
    };
  };
  addEventListener('click', click, { capture: true, once: true });
}

/** Opens the page and begins a game, with this lot if it matters. */
export async function beginGame(page: Page, opponent: number, colour: Color, lot?: string) {
  await page.goto('./#play');
  await page.getByRole('button', { name: `Opponent ${opponent}` }).click();
  await page.getByRole('button', { name: colour === 'white' ? 'White' : 'Black' }).click();
  if (lot) await page.evaluate(drawWithNextClick, byteOf(lot));
  await page.getByRole('button', { name: 'Begin the game' }).click();
  // Before that, the board does not take any moves.
  await page.getByRole('button', { name: 'Resign' }).waitFor();
  return sitDown(page, colour);
}

/** The board for whoever has these pieces, and how they play a whole game on it. */
export function sitDown(page: Page, colour: Color) {
  const board = new ScreenBoard(page);
  board.bottom = colour;
  const player: Player = {
    sees: (position) => board.shows(position),
    move: (from, to) => board.drag(from, to),
  };
  return { board, play: (moves: string) => playGame(player, colour, moves) };
}

/** Makes the moves of the player in this game, and waits for those of the opponent. */
export async function playGame(player: Player, colour: Color, moves: string): Promise<void> {
  let line = Line.fromStart();
  for (const uci of moves.split(' ')) {
    const isPlayers = line.position.turn === colour;
    if (isPlayers) await player.move(uci.slice(0, 2), uci.slice(2));
    line = line.play(move(uci));
    // What a move of the player leads to is only there for half a second, unless it ends the game.
    if (!isPlayers || line.position.isEnd()) await player.sees(makeBoardFen(line.position.board));
  }
}

/**
 * What the engine finds whenever it is the turn of this side in a game: its move there is by far the
 * best. That is for the first eight half-moves, in which the opponent wants to know about all moves.
 */
export function findingsFor(moves: string, side: Color): string[][] {
  let line = Line.fromStart();
  return moves.split(' ').flatMap((uci) => {
    const { position } = line;
    line = line.play(move(uci));
    if (position.turn !== side) return [];
    const others = allMoves(position).filter((one) => one !== uci);
    return [
      [`score cp 0 nodes 1 pv ${uci}`, ...others.map((one) => `score cp -900 nodes 1 pv ${one}`)],
    ];
  });
}

/**
 * So many games of 40 moves for each side, as somebody has played them one after the other. In none
 * of them there is any plan, and in the end the player resigns.
 */
export function longGames(count: number): KeptEntry[] {
  let game = begin('white');
  for (let i = 0; game.line.ply < 80; i++) {
    const moves = allMoves(game.line.position);
    const next = game.play(move(moves[i % moves.length]!), 2500);
    if (!next.end) game = next;
  }
  const entries: Entry[] = [...game.resign().entries];
  const device = newId();
  return Array.from({ length: count }, (_, i) => {
    const id = newId();
    const began = Date.parse('2026-01-01T12:00:00Z') + i * 3_600_000;
    const ids = entries.map(newId);
    return entries.map((entry, j) => ({
      ...entry,
      ...(j > 0 && { after: shortId(ids[j - 1]!) }),
      version: 1 as const,
      id: ids[j]!,
      game: id,
      device,
      time: began + j * 3000,
    })) as KeptEntry[];
  }).flat();
}
