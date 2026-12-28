/** The games that opponents play against each other, to find out how strong they are. */
import { createHash } from 'node:crypto';
import { makeFen } from 'chessops/fen';
import type { Color, NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import { Line } from '../src/board/line';
import type { ComparingEngine, Finding, Score } from '../src/engine/engine';
import { writeMove } from '../src/engine/uci';
import { endOnBoard } from '../src/game/end';
import type { End } from '../src/game/entry';
import { moveOf, opponents, opponentWith, type Opponent } from '../src/game/opponents';
import type { Contestant, Table } from '../src/game/test-games.test-support';
import { lot } from '../src/session/lot';
import { balance, exchange, kept, value, worth } from '../src/why/material';
import { steps } from '../src/why/steps';
import { withEveryMove } from './draw';

export const contestants: readonly Contestant[] = [
  ...opponents.map((_, i) => i + 1),
  'anchor',
  'oneMove',
];

/** The lowest `Skill Level` of Stockfish. Its developers have measured that one themselves. */
const anchor: Opponent = { kind: 'skilled', skill: 0 };

/** The program that thinks one move ahead does not play like any opponent. */
const opponentOf = (who: Contestant): Opponent | undefined =>
  who === 'anchor' ? anchor : who === 'oneMove' ? undefined : opponentWith(who);

/** What is left of a test game when it is over. */
export interface TestGame {
  /** All moves of both sides, the way chess programs write them. */
  moves: string;
  /** There is none if it was a draw. */
  winner?: Color;
}

/** Plays a whole game. With the same lot, it is always the same one. */
export async function playGame(
  white: Contestant,
  black: Contestant,
  gameLot: string,
  engine: ComparingEngine,
): Promise<TestGame> {
  const moves: string[] = [];
  let line = Line.fromStart();
  let end: End | undefined;
  while (!(end = endOnBoard(line))) {
    const who = line.position.turn === 'white' ? white : black;
    const move = await moveBy(who, line, gameLot, engine);
    moves.push(writeMove(line.position, move));
    line = line.play(move);
  }
  return { moves: moves.join(' '), ...(end.winner && { winner: end.winner }) };
}

/** What somebody plays at the end of this line. */
export async function moveBy(
  who: Contestant,
  line: Line,
  gameLot: string,
  engine: ComparingEngine,
): Promise<NormalMove> {
  const opponent = opponentOf(who);
  if (!opponent) return oneMove(line, lot(`${gameLot} ${makeFen(line.position.toSetup())}`));
  const move = await moveOf(opponent, line, gameLot, engine);
  if (!move) throw new Error('The engine does not work');
  return move;
}

/**
 * What a program plays that thinks no further than one move. It gives mate if it can, otherwise it
 * takes the most valuable piece, and it draws from whatever is left.
 */
function oneMove(line: Line, drawn: number): NormalMove {
  const all = withEveryMove(line);
  const mates = all.filter(({ position }) => position.isCheckmate());
  const most = Math.max(...all.map(taken));
  const best = mates.length ? mates : all.filter((next) => taken(next) === most);
  return best[Math.floor(drawn * best.length)]!.lastMove!;
}

/** What the last move of a line has taken, in pawns. */
function taken(line: Line): number {
  const [last] = steps(line.back());
  return last?.taken === undefined ? 0 : value(last.before, last.taken);
}

/** How a side plays, where somebody who does not care at all would play otherwise. */
export interface Habits {
  /** How often it could win a piece by taking back, and how often it has taken back there. */
  takesBack: { could: number; did: number };
  /** Whether it has given away its queen in its first ten moves, for a rook at most. */
  leavesQueen: boolean;
}

export function habitsIn(moves: string): Record<Color, Habits> {
  const nothing = (): Habits => ({ takesBack: { could: 0, did: 0 }, leavesQueen: false });
  const habits = { white: nothing(), black: nothing() };
  let line = Line.fromStart();
  for (const uci of moves.split(' ')) {
    const next = line.play(parseUci(uci) as NormalMove);
    const own = habits[line.position.turn];
    if (taken(line) && exchange(line.position, line.lastMove!.to) >= worth.knight) {
      own.takesBack.could++;
      if (next.lastMove!.to === line.lastMove!.to) own.takesBack.did++;
    }
    own.leavesQueen ||= next.ply <= 20 && losesQueen(next);
    line = next;
  }
  return habits;
}

/** Whether the last move of a line leaves its queen to be taken, for a rook at most. */
function losesQueen(line: Line): boolean {
  const { position: before } = line.back();
  const side = before.turn;
  return [...line.position.board.pieces(side, 'queen')].some(
    (square) =>
      balance(before, side) - kept(line.position, side, square) >= worth.queen - worth.rook,
  );
}

/** The fingerprints of everybody who plays test games. */
export async function fingerprints(): Promise<Table['fingerprints']> {
  const all = contestants.map(async (who) => [who, await fingerprint(who)] as const);
  return Object.fromEntries(await Promise.all(all));
}

/**
 * Eight letters that change as soon as somebody plays in another way: with another setting, by
 * another rule, or because they ask the engine something else. That needs no engine, only a moment.
 */
export async function fingerprint(who: Contestant, plays = moveBy): Promise<string> {
  const hash = createHash('sha256').update(JSON.stringify(opponentOf(who) ?? who));
  for (const { line, found } of (madeUp ??= makeUp())) {
    const engine: ComparingEngine = {
      search: () => Promise.reject(new Error('Nobody asks for a single move')),
      bestMoves: async (asked, count, nodes, _signal, depth) => {
        hash.update(` ${asked === line} ${count} ${nodes} ${depth}`);
        return found.slice(0, count);
      },
    };
    for (const gameLot of 'abcd') {
      hash.update(` ${makeUci(await plays(who, line, gameLot, engine))}`);
    }
  }
  return hash.digest('hex').slice(0, 8);
}

/** Positions from games that never happened, and what an engine might have found there. */
let madeUp: { line: Line; found: Finding[] }[] | undefined;

function makeUp(): { line: Line; found: Finding[] }[] {
  const all = [];
  for (let game = 0; game < 30; game++) {
    let line = Line.fromStart();
    while (line.ply < 24 && !line.position.isEnd()) {
      const name = `made up ${game} ${line.ply}`;
      const next = withEveryMove(line);
      // In some of them, the moves are close together, and in others up to thirty pawns apart.
      const apart = 3000 ** lot(name);
      const found = next
        .map(({ lastMove }, i) => ({ cp: -Math.round(apart * lot(`${name} ${i}`)), lastMove }))
        .sort((a, b) => b.cp - a.cp)
        .map(({ cp, lastMove }, i) => ({ score: mateIn(game, i) ?? { cp }, moves: [lastMove!] }));
      all.push({ line, found });
      line = next[Math.floor(lot(`${name} next`) * next.length)]!;
    }
  }
  return all;
}

/** What the best moves and all others lead to in some of these games, where mates come up. */
function mateIn(game: number, i: number): Score | undefined {
  // The more moves it takes to be mated, the better.
  const mated = { mate: Math.min(-1, i - 5) };
  switch (game % 10) {
    case 0:
      return i < 3 ? { mate: i + 1 } : undefined;
    case 1:
      return i > 0 ? mated : undefined;
    case 2:
      return mated;
  }
}
