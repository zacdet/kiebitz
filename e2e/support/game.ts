import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { Line } from '../../src/board/line';
import type { Case } from '../../src/game/cases.test-support';
import { allMoves, move } from '../../src/game/game.test-support';
import { ScreenBoard } from './board';
import type { Player } from './own-puzzles';

/** Whole games of which it is known that the opponent plays them like that. */
export const games: Case[] = JSON.parse(readFileSync('src/game/cases.json', 'utf8'));

/** A lot of theirs is the same byte again and again. */
export const byteOf = (lot: string): number => parseInt(lot.slice(0, 2), 16);

/** From the next page on, every game has this lot. */
export async function useLot(page: Page, lot: string): Promise<void> {
  await page.addInitScript(drawAlways, byteOf(lot));
}

/** Runs in the page: whatever is drawn from now on, it is this byte again and again. */
export function drawAlways(byte: number): void {
  crypto.getRandomValues = (bytes) => (bytes as unknown as Uint8Array).fill(byte) as never;
}

/** Opens the page and begins a game. */
export async function beginGame(page: Page, opponent: number, colour: Color) {
  await page.goto('./#play');
  await page.getByRole('button', { name: `Opponent ${opponent}` }).click();
  await page.getByRole('button', { name: colour === 'white' ? 'White' : 'Black' }).click();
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
