import { setTimeout as wait } from 'node:timers/promises';
import { Chess } from 'chessops/chess';
import { expect, test } from 'vitest';
import type { ComparingEngine } from '../src/engine/engine';
import { writeFinding } from '../src/why/cases.test-support';
import { play, position } from '../src/why/play.test-support';
import { withStockfish } from './stockfish';

// The rules have tests of their own, next to them. Here is what only the real engine can show.

const middlegame = position('r2q1rk1/pp2bppp/2n1bn2/3p4/3N4/2N1B3/PPP1BPPP/R2Q1RK1 w - - 4 11');
const endgame = position('8/5pk1/6p1/7p/3R3P/6P1/r4P2/6K1 w - - 0 40');

const threeMoves = async (engine: ComparingEngine) =>
  (await engine.bestMoves(middlegame, 3, 200_000)).map(writeFinding);

test('a search that lets another one go first finds the same as without it', async () => {
  const [alone, interrupted] = await withStockfish([false, true], async (isInterrupted, engine) => {
    const over: string[] = [];
    // Then it is loaded, and the next one begins at once.
    await engine.search(endgame, 1000);
    const patient = threeMoves(engine.inBackground);
    void patient.then(() => over.push('in the background'));
    if (isInterrupted) {
      // It is in the middle of it by now.
      await wait(50);
      await engine.search(endgame, 20_000);
      over.push('waited for');
    }
    return { found: await patient, over };
  });
  expect(interrupted!.over).toEqual(['waited for', 'in the background']);
  expect(alone!.found).toHaveLength(3);
  expect(interrupted!.found).toEqual(alone!.found);
});

test('a search for one move finds the same after one for several', async () => {
  const [alone, after] = await withStockfish([false, true], async (isSecond, engine) => {
    if (isSecond) await threeMoves(engine);
    return writeFinding((await engine.search(endgame, 100_000))!);
  });
  expect(after).toEqual(alone);
});

test('every move of a position gets its score', async () => {
  const [found] = await withStockfish([Chess.default()], (one, engine) =>
    engine.bestMoves(one, Infinity, 20_000),
  );
  const moves = found!.map((finding) => writeFinding(finding).moves.split(' ')[0]);
  expect(new Set(moves).size, 'White begins with one of 20 moves').toBe(20);
  expect(moves).toHaveLength(20);
});

test('it knows from the moves before that a position comes up for the third time', async () => {
  // Black is two rooks down and moves the king back and forth. White could give mate, but does not.
  const game = play('6k1/5ppp/8/8/8/8/5PPP/RR4K1 w - - 0 1', 'b1c1 g8f8 c1b1 f8g8 b1c1 g8f8 c1b1');
  const [withMoves, without] = await withStockfish([game, game.position], async (one, engine) => {
    const found = await engine.bestMoves(one, Infinity, 20_000);
    return found.map(writeFinding).find(({ moves }) => moves.startsWith('f8g8'));
  });
  expect(withMoves).toEqual({ cp: 0, moves: 'f8g8' });
  expect(without, 'the position alone does not say that').toMatchObject({ mate: -1 });
});
