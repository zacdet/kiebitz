import type { Chess } from 'chessops/chess';
import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { Line } from '../board/line';
import type { ComparingEngine, SharedEngine } from '../engine/engine';
import type { Entry } from '../game/entry';
import { Game } from '../game/game';
import { allMoves, begin, play } from '../game/game.test-support';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { Reviewing, type Scene } from './reviewing';

/** What an engine finds after these moves, looking at so many positions. */
type Finds = (moves: string, nodes: number) => WrittenFinding | undefined;

/** White gives away a knight, and Black takes it. */
const knight = 'e2e4 e7e5 g1f3 b8c6 f3g5';
const findsKnight: Finds = (moves) =>
  ({
    'e2e4 e7e5 g1f3 b8c6': { cp: 30, moves: 'f1b5 a7a6' },
    [knight]: { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
    [`${knight} d8g5`]: { cp: -420, moves: 'd2d4 g5g6' },
    [`${knight} d8g5 d2d4`]: { cp: 420, moves: 'g5g6 b1c3' },
  })[moves];

const movesOf = (line: Line) => line.first().rest.slice(0, line.ply).map(makeUci).join(' ');

/** Somebody looks at a game that has ended by giving up. Where nobody says what, all is equal. */
function open(game: Game, finds: Finds = () => undefined) {
  /** What the engine was asked: after how many moves, and how many thousands of positions. */
  const asked: string[] = [];
  const state = { works: true };
  const engineOf = (sign: string): ComparingEngine => {
    const bestMoves: ComparingEngine['bestMoves'] = async (asks, _count, nodes, signal) => {
      const line = asks instanceof Line ? asks : lineOf(asks);
      asked.push(`${sign}${line.ply} ${nodes / 1000}`);
      await Promise.resolve();
      if (!state.works || signal?.aborted) return [];
      const best = allMoves(line.position)[0]!;
      return [readFinding(finds(movesOf(line), nodes) ?? { cp: 0, moves: best })];
    };
    return { search: async (...ask) => (await bestMoves(ask[0], 1, ask[1], ask[2]))[0], bestMoves };
  };
  /** Not everybody who asks about a position says how it has come up. */
  const lineOf = (position: Chess) =>
    [...game.own.map(({ line }) => line), game.line]
      .flatMap((line) => Array.from({ length: line.ply + 1 }, (_, ply) => line.at(ply)))
      .find((line) => line.position.toSetup() === position.toSetup()) ?? Line.from(position);
  const engine: SharedEngine = { ...engineOf('!'), inBackground: engineOf('') };
  const scenes: Scene[] = [];
  const reviewing = new Reviewing(game, engine, (scene) => scenes.push(scene));
  return { asked, reviewing, scenes, state, latest: () => scenes.at(-1)! };
}

const settle = () => new Promise((done) => setTimeout(done));

test('the engine looks at every position once, and the curve grows with it', async () => {
  const { asked, reviewing, scenes } = open(play(begin('white'), 'e2e4 e7e5 g1f3').resign());
  reviewing.start();
  await settle();
  expect(asked).toEqual(['0 100', '1 100', '2 100', '3 100']);
  const known = scenes.map(
    ({ review }) => review.chances.filter((one) => one !== undefined).length,
  );
  expect(known).toEqual([1, 1, 2, 3, 4, 4]);
  expect(scenes.map(({ isBusy }) => isBusy)).toEqual([true, true, true, true, true, false]);
});
