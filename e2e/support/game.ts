import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen, makeFen } from 'chessops/fen';
import type { Color, Role } from 'chessops/types';
import { GLANCE } from '../../src/blunder/examine';
import { Line } from '../../src/board/line';
import { NODES } from '../../src/engine/engine';
import type { Case } from '../../src/game/cases.test-support';
import { shortId, type Entry, type KeptEntry } from '../../src/game/entry';
import { evaluationOf, evaluationsOf } from '../../src/game/evaluation';
import { Game } from '../../src/game/game';
import {
  allMoves,
  begin,
  finished,
  kept,
  looked,
  move,
  play,
} from '../../src/game/game.test-support';
import de from '../../src/i18n/de/why';
import { newId } from '../../src/progress/id';
import type { WrittenFinding } from '../../src/why/cases.test-support';
import type { Lost } from '../../src/why/lost';
import { sentence } from '../../src/why/sentence';
import { withoutMove } from '../../src/why/steps';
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

/**
 * The board, the two buttons that are always there with it, and whatever else there is to do. All of
 * them come in this order.
 */
export const inGame = (page: Page) => page.getByRole('main').locator('cg-board, button, a');

/** Where a player gets to all of their games from: before a game, or from one by the arrow. */
export const allGames = (page: Page) =>
  page.getByRole('link', { name: /^(All games|Back to Your games)/ });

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
      // After a blunder that allows a mate, the app wants to know whether there was one already.
      const unmoved = 'mate' in (except[played.join(' ')] ?? {}) && withoutMove(line);
      if (unmoved)
        found[makeFen(unmoved.toSetup())] = `score cp 0 nodes 1 pv ${allMoves(unmoved)[0]}`;
    }
  }
  return knows(found);
}

/**
 * So many games of 40 moves for each side, as somebody has played them one after the other. In none
 * of them there is any plan, and in the end the player resigns. What the engine has found is more
 * than half of a real game, once somebody has looked at its review. But few tests need it, nor that
 * each of them has stopped twice, nor that no two of them have the same moves.
 */
export function longGames(
  count: number,
  { areDifferent = false, ...what }: { areDifferent?: boolean } & WhatIsInIt = {},
): KeptEntry[] {
  const always = longGame(0, what);
  const device = newId();
  return Array.from({ length: count }, (_, i) => {
    const entries = areDifferent ? longGame(i, what) : always;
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

interface WhatIsInIt {
  areEvaluated?: boolean;
  haveStopped?: boolean;
}

/** What happens in one of them. With another first move, all the others are different, too. */
function longGame(first: number, { areEvaluated, haveStopped }: WhatIsInIt): Entry[] {
  let game = begin('white');
  let review: Entry[] = [];
  for (let i = first; game.line.ply < 80; i++) {
    const moves = allMoves(game.line.position);
    const uci = moves[i % moves.length]!;
    const next = game.play(move(uci), 2500);
    if (!next.end) game = next;
    if (haveStopped && next.line.ply % 40 === 1)
      game = game.note({ kind: 'halt', move: uci, cost: 'worse' }).note({ kind: 'hint' });
  }
  if (areEvaluated) {
    const { line, own } = game;
    const found = (ply: number, moves = 16) => ({
      score: { cp: 35 },
      moves: line.at(ply).rest.slice(0, moves),
    });
    for (const [i, { line: move }] of own.entries()) {
      const look = { before: found(move.ply - 1), after: found(move.ply) };
      // The first one may have been a blunder. It was none, but only the long look could tell.
      game = game.note(evaluationOf(move, look, i === 0 ? NODES : GLANCE));
    }
    // About as many moves of a game look wrong. After more positions, the lines are longer.
    const longer = Array.from({ length: 30 }, (_, i) => 10 + i);
    review = evaluationsOf(
      longer.map((ply) => ({ ask: line.at(ply), nodes: NODES, finding: found(ply, 20) })),
    );
  }
  return [...game.resign().entries, ...review];
}

/** Something that White does wrong. */
interface Slip {
  /** The moves up to there, with the wrong one at the end. */
  moves: string;
  /** The pieces before the wrong one. */
  pieces: string;
  /** What falls after it: this piece, on the square that it has just gone to. */
  piece: Role;
  /** What would have been better, and what follows the wrong move until nothing falls for a while. */
  better: string;
  reply: string;
}

/** The knight takes the bishop. */
export const bishopLost: Slip = {
  moves: 'e2e4 e7e5 f1a6',
  pieces: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR',
  piece: 'bishop',
  better: 'g1f3 b8c6',
  reply: 'b8a6 b1c3 d7d6 d2d4 e5d4 d1d4 g8e7 g1f3 e7c6 d4d3',
};

/** The knight takes the queen. */
export const queenLost: Slip = {
  moves: 'e2e4 e7e5 d1h5 b8c6 h5e5',
  pieces: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR',
  piece: 'queen',
  better: 'f1c4 g7g6',
  reply: 'c6e5 d2d4 e5c6 g1f3 d7d6 b1c3',
};

/**
 * A game from so many days ago, as it comes out of a file. It has stopped at this blunder, so the
 * player has made a better move, and resigned after that.
 */
export function stoppedGame(
  days: number,
  { moves, piece, better, reply }: Slip,
  now = Date.now(),
): KeptEntry[] {
  const game = play(begin('white', { opponent: { number: 3, version: 1 }, halts: true }), moves);
  const wrong = moves.split(' ').at(-1)!;
  const { to: about } = move(wrong);
  const lost: Lost = { kind: 'newSquare', says: 'newSquare', pieces: [piece], about };
  const halted = looked(game, { cp: 30, moves: better }, { cp: 900, moves: reply })
    .note({ kind: 'halt', move: wrong, cost: 'material', lost })
    .takeBack();
  const over = play(halted, better.split(' ')[0]!).resign();
  const from = now - days * 24 * 60 * 60_000;
  return kept(`game with ${wrong}`, over.entries, from).map((entry) => ({
    ...entry,
    device: 'another one',
  }));
}

/**
 * A game in which the player has lost a bishop. Four days later, at this time, that blunder has come
 * again in a round of its own.
 */
export function blunderAgain(time: number): KeptEntry[] {
  const game = stoppedGame(4, bishopLost, time);
  const { version, id, game: name, device } = game.at(-1)!;
  const tried = {
    kind: 'attempt',
    position: `${bishopLost.pieces} w KQkq - 0 2`,
    round: 'blunders',
    solved: true,
    duration: 5000,
  } as const;
  const entry = { version, id: 'again', after: shortId(id), game: name, device, time };
  return [...game, { ...tried, ...entry }];
}

/** These games as they come out of a file, one every hour from this time on. */
const oneEveryHour = (from: number, games: Game[], name = 'g'): KeptEntry[] =>
  games.flatMap(({ entries }, i) =>
    kept(`${name}${i}`, entries, from + i * 3_600_000).map((entry) => ({
      ...entry,
      device: 'another one',
    })),
  );

/** Games that count for the Elo: against whom, and whether the player has won. */
export const countedGames = (from: number, ...games: [opponent: number, isWon: boolean][]) =>
  oneEveryHour(
    from,
    games.map(([number, isWon]) => finished(number, isWon, 1)),
  );

/** One game that counts for the Elo, and one for every reason why a game that is over does not. */
export function gamesOfEveryKind(from: number): KeptEntry[] {
  const game = begin('white', { opponent: { number: sensible, version: 1 }, halts: true });
  const stopped = play(game, 'f2f3 e7e5 g2g4').note({ kind: 'halt', move: 'g2g4', cost: 'mate' });
  const over = [
    play(game, foolsMate),
    // Nobody has measured the opponents of this version.
    play(begin('white'), foolsMate),
    play(game, 'e2e4 e7e5').takeBack().resign(),
    stopped.note({ kind: 'solution' }).resign(),
    stopped.takeBack().resign(),
    Game.of([...game.entries, { kind: 'end', by: 'abandoned' }]),
  ];
  // The clock was wrong when somebody played the last one.
  const ahead = oneEveryHour(Date.now() + 24 * 3_600_000, over.slice(0, 1), 'ahead');
  return [...oneEveryHour(from, over), ...ahead];
}

/** A game that has stopped at a draw. It is not over before the player has decided. */
export function stoppedAtDraw(from: number): KeptEntry[] {
  const game = begin('black', { opponent: { number: sensible, version: 1 }, halts: true });
  return oneEveryHour(from, [play(game, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')]);
}
