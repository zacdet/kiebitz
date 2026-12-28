import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { expect, test } from 'vitest';
import type { Line } from '../src/board/line';
import type { ComparingEngine } from '../src/engine/engine';
import { writeMove } from '../src/engine/uci';
import cases from '../src/game/cases.json';
import type { Case } from '../src/game/cases.test-support';
import { begin, move, play } from '../src/game/game.test-support';
import { moveOf, opponents, opponentWith } from '../src/game/opponents';
import { knownMovesOf } from '../src/game/test-games.test-support';
import { withStockfish } from './stockfish';

// The rules have tests of their own, next to them. Here is what only the real engine can show.

/**
 * For the strongest opponent, every search takes more than a second, and there are many. On a busy
 * machine, they take minutes.
 */
const timeout = 300_000;

test(
  'with the same lot, an opponent plays the same after the same moves',
  { timeout },
  async () => {
    const early = play(begin('white'), 'e2e4 e7e5 g1f3').line;
    const later = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1h1').line;
    const moves = await withStockfish([...opponents], async (opponent, engine) => {
      const all: string[] = [];
      // The engine looks at something else in between.
      for (const line of [early, later, early, later]) {
        all.push(makeUci((await moveOf(opponent, line, 'a', engine))!));
      }
      return all;
    });
    for (const all of moves) expect(all.slice(2)).toEqual(all.slice(0, 2));
  },
);

test(
  'twenty games begin in at least five ways, although the player does the same every time',
  { timeout },
  async () => {
    const both = [
      { player: 'white', moves: ['e2e4', 'g1f3'] },
      { player: 'black', moves: ['e7e5', 'd7d6'] },
    ] as const;
    const all = opponents.flatMap((opponent) => both.map((plan) => ({ opponent, ...plan })));
    const found = await withStockfish(all, async ({ opponent, player, moves }, engine) => {
      const once = remembering(engine);
      const ways = new Set<string>();
      for (let game = 1; game <= 20 && ways.size < 5; game++) {
        let { line } = begin(player);
        const answers: string[] = [];
        for (const own of moves) {
          if (player === 'white') line = line.play(move(own));
          const answer = (await moveOf(opponent, line, `game ${game}`, once))!;
          answers.push(makeUci(answer));
          line = line.play(answer);
          if (player === 'black') line = line.play(move(own));
        }
        ways.add(answers.join(' '));
      }
      return ways.size;
    });
    for (const [i, { opponent, player }] of all.entries()) {
      const who = `opponent ${opponents.indexOf(opponent) + 1}, and the player has ${player}`;
      expect(found[i], who).toBe(5);
    }
  },
);

test('there is a whole game against every opponent, with either colour', () => {
  const all = (cases as Case[]).map(({ opponent, player }) => `${opponent} ${player}`);
  for (const [i] of opponents.entries()) {
    expect(all).toEqual(expect.arrayContaining([`${i + 1} white`, `${i + 1} black`]));
  }
  for (const { least = 0, moves } of cases as Case[]) {
    expect(moves.split(' ').length, moves).toBeGreaterThanOrEqual(least);
  }
});

test(
  'the opponents still play the games of the browser tests. Otherwise `pnpm game:cases` renews them',
  { timeout },
  async () => {
    const played = await withStockfish(cases as Case[], async (one, engine) => {
      let { line } = begin(one.player);
      const moves: string[] = [];
      for (const own of one.moves.split(' ')) {
        const isPlayers = line.position.turn === one.player;
        const next = isPlayers
          ? move(own)
          : (await moveOf(opponentWith(one.opponent), line, one.lot, engine))!;
        moves.push(writeMove(line.position, next));
        line = line.play(next);
      }
      return moves.join(' ');
    });
    expect(played).toEqual(cases.map(({ moves }) => moves));
  },
);

test('the opponents still play as in the test games', { timeout }, async () => {
  const known = opponents.flatMap(({ kind }, i) => knownMovesOf(i + 1, kind === 'best' ? 4 : 20));
  const played = await withStockfish(known, async ({ opponent, lot, before }, engine) => {
    const { line } = play(begin('white'), before);
    return writeMove(line.position, (await moveOf(opponentWith(opponent), line, lot, engine))!);
  });
  expect(played).toEqual(known.map(({ uci }) => uci));
});

/** It always finds the same in the same position, so it is enough to ask it once. */
function remembering(engine: ComparingEngine): ComparingEngine {
  const known = new Map<string, ReturnType<ComparingEngine['bestMoves']>>();
  return {
    search: (...question) => engine.search(...question),
    bestMoves: (line, ...others) => {
      const position = makeFen((line as Line).position.toSetup());
      const found = known.get(position) ?? engine.bestMoves(line, ...others);
      known.set(position, found);
      return found;
    },
  };
}
