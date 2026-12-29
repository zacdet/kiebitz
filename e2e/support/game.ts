import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen, makeFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { GLANCE } from '../../src/blunder/examine';
import { Line } from '../../src/board/line';
import { NODES } from '../../src/engine/engine';
import type { Case } from '../../src/game/cases.test-support';
import { shortId, type Entry, type KeptEntry } from '../../src/game/entry';
import { evaluationOf, evaluationsOf } from '../../src/game/evaluation';
import { allMoves, begin, move } from '../../src/game/game.test-support';
import de from '../../src/i18n/de/why';
import { newId } from '../../src/progress/id';
import type { WrittenFinding } from '../../src/why/cases.test-support';
import { sentence } from '../../src/why/sentence';
import { ScreenBoard } from './board';
import { knows } from './engine';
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

/** No other reason for a blunder needs more room, in German where most are longer. */
export const longestReason = sentence(
  { says: 'wouldClearTheWay', pieces: ['knight', 'bishop', 'queen'] },
  de,
);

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

/**
 * Opens the page and begins a game: with this lot if it matters, and it stops at blunders only if the
 * test says so.
 */
export async function beginGame(
  page: Page,
  opponent: number,
  colour: Color,
  { lot, halts }: { lot?: string; halts?: boolean } = {},
) {
  await page.goto('./#play');
  await page.getByRole('button', { name: `Opponent ${opponent}` }).click();
  await page.getByRole('button', { name: colour === 'white' ? 'White' : 'Black' }).click();
  if (lot) await page.evaluate(drawWithNextClick, byteOf(lot));
  await page.getByRole('button', { name: halts ? 'Stop at blunders' : 'Play normally' }).click();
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
 * best. In the first eight half-moves the opponent wants to know about all moves, and then about
 * four of them.
 */
export function findingsFor(moves: string, side: Color): string[][] {
  let line = Line.fromStart();
  return moves.split(' ').flatMap((uci, ply) => {
    const { position } = line;
    line = line.play(move(uci));
    if (position.turn !== side) return [];
    const others = allMoves(position).filter((one) => one !== uci);
    // Even with much luck, the opponent never makes one of these.
    const bad = others.slice(0, ply < 8 ? undefined : 3).map((one) => `cp -9000 nodes 1 pv ${one}`);
    return [[`cp 0 nodes 1 pv ${uci}`, ...bad].map((one) => `score ${one}`)];
  });
}

/**
 * What the engine finds whenever the app looks at the moves in these games: both sides always stand
 * equally well and play the best move, except after some of them.
 */
export function goodMoves(games: string[], except: Record<string, WrittenFinding> = {}) {
  const found: Record<string, string> = {};
  for (const moves of [...games, ...Object.keys(except)]) {
    let line = Line.fromStart();
    const played: string[] = [];
    for (const next of [...moves.split(' '), undefined]) {
      const { position } = line;
      if (position.isEnd()) break;
      const best = { cp: 0, moves: next ?? allMoves(position)[0]! };
      const { moves: how, ...score } = except[played.join(' ')] ?? best;
      const words = `score ${Object.entries(score).flat().join(' ')} nodes 1 pv ${how}`;
      // The app names the moves up to there, or only the position when it looks for the reason.
      const sofar = played.length ? `${INITIAL_FEN} moves ${played.join(' ')}` : INITIAL_FEN;
      found[sofar] = found[makeFen(position.toSetup())] = words;
      if (!next) break;
      played.push(next);
      line = line.play(move(next));
    }
  }
  return knows(found);
}

/**
 * So many games of 40 moves for each side, as somebody has played them one after the other. In none
 * of them there is any plan, and in the end the player resigns. What the engine has found is more
 * than half of a real game, once somebody has looked at its review. But few tests need it.
 */
export function longGames(count: number, { areEvaluated = false } = {}): KeptEntry[] {
  let game = begin('white');
  let review: Entry[] = [];
  for (let i = 0; game.line.ply < 80; i++) {
    const moves = allMoves(game.line.position);
    const next = game.play(move(moves[i % moves.length]!), 2500);
    if (!next.end) game = next;
  }
  if (areEvaluated) {
    const { line, own } = game;
    const found = (ply: number, moves = 16) => ({
      score: { cp: 35 },
      moves: line.at(ply).rest.slice(0, moves),
    });
    for (const { line: move } of own) {
      const look = { before: found(move.ply - 1), after: found(move.ply) };
      game = game.note(evaluationOf(move, look, GLANCE));
    }
    // About as many moves of a game look wrong. After more positions, the lines are longer.
    const longer = Array.from({ length: 30 }, (_, i) => 10 + i);
    review = evaluationsOf(
      longer.map((ply) => ({ ask: line.at(ply), nodes: NODES, finding: found(ply, 20) })),
    );
  }
  const entries: Entry[] = [...game.resign().entries, ...review];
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
