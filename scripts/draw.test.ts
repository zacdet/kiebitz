import { makeUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { puzzles as all } from '../content/packs.test-support';
import type { Engine } from '../src/engine/engine';
import { belongsTo, exercises } from '../src/practice/exercises';
import { addDrawn, draw, usedBefore, wrongMoveFor, type Draw } from './draw';

/** Enough for these tests, and much faster than all of them. */
const puzzles = all.filter((_, i) => i % 10 === 0);

/** An engine for which a position is the better, the more moves there are in it. */
const engine: Engine = {
  search: (position) => {
    const moves = [...position.allDests()].flatMap(([from, dests]) =>
      [...dests].map((to) => ({ from, to })),
    );
    return Promise.resolve({ score: { cp: moves.length }, moves });
  },
};

const ids = (draws: Draw[]) => draws.map(({ puzzle, ply }) => `${puzzle.id} ${ply}`);

/** The exercises it draws from. */
const keys = exercises.filter(({ area }) => area !== 'strategy').map(({ key }) => key);

test('the same seed always draws the same, in whatever order the puzzles come', () => {
  const first = draw(puzzles, 'a', 51);
  expect(ids(draw(puzzles.toReversed(), 'a', 51))).toEqual(ids(first));
  expect(ids(draw(puzzles, 'a', 34))).toEqual(ids(first).slice(0, 34));
  expect(ids(draw(puzzles, 'b', 51))).not.toEqual(ids(first));
});

test('it draws equally from the exercises without strategy, and no puzzle twice', () => {
  const draws = draw(puzzles, 'a', 3 * keys.length);
  expect(new Set(draws.map(({ puzzle }) => puzzle.id)).size).toBe(3 * keys.length);
  for (const key of keys) {
    const own = draws.filter((draw) => draw.exercise.key === key);
    expect(own).toHaveLength(3);
    for (const { exercise, puzzle } of own) expect(belongsTo(exercise, puzzle)).toBe(true);
  }
});

test('it leaves out puzzles that were used before', () => {
  const first = draw(puzzles, 'a', 34);
  const used = new Set(first.map(({ puzzle }) => puzzle.id));
  for (const { puzzle } of draw(puzzles, 'a', 34, used)) expect(used).not.toContain(puzzle.id);
});

test('the same seed draws the same again, even though its puzzles count as used for others', () => {
  const before = '# Not a puzzle\naaaaa\n';
  const first = draw(puzzles, '21', 34, usedBefore(before, '21'));
  const then = addDrawn(before, '21', first);
  const second = draw(puzzles, '22', 34, usedBefore(then, '22'));
  const drawn = new Set(first.map(({ puzzle }) => puzzle.id));
  for (const { puzzle } of second) expect(drawn).not.toContain(puzzle.id);

  const now = addDrawn(then, '22', second);
  expect(ids(draw(puzzles, '21', 34, usedBefore(now, '21')))).toEqual(ids(first));
  expect(ids(draw(puzzles, '22', 34, usedBefore(now, '22')))).toEqual(ids(second));
  expect(addDrawn(now, '21', first), 'nothing stands there twice').toBe(now);
  expect(usedBefore(now, '23').size).toBe(1 + 34 + 34);
});

test('the wrong move is a move of the player that neither solves the puzzle nor gives mate', async () => {
  const draws = draw(puzzles, 'a', 170);
  for (const one of draws) {
    const { puzzle, ply } = one;
    const wrong = await wrongMoveFor(one, engine);
    expect(ply % 2).toBe(1);
    expect(wrong.ply).toBe(ply + 1);
    expect(makeUci(wrong.lastMove!)).not.toBe(puzzle.moves[ply]);
    expect(wrong.position.isCheckmate()).toBe(false);
  }
  // Any move of the player may be the wrong one, not only the first.
  expect(new Set(draws.map(({ ply }) => ply)).size).toBeGreaterThan(2);
});

test('a pawn may become any piece', async () => {
  const isPromotion = ({ puzzle, ply }: Draw) => puzzle.moves[ply]!.length === 5;
  const drawn = { ...draw(puzzles, 'a', 170).find(isPromotion)!, plausible: false };
  const seeds = Array.from({ length: 200 }, (_, i) => `${i}`);
  const wrong = await Promise.all(seeds.map((seed) => wrongMoveFor({ ...drawn, seed }, engine)));
  const pieces = new Set(wrong.map(({ lastMove }) => lastMove!.promotion));
  for (const piece of ['rook', 'bishop', 'knight']) expect(pieces).toContain(piece);
});

test('every other wrong move is one of the five best', async () => {
  const draws = draw(puzzles, 'a', 2 * keys.length);
  expect(draws.filter(({ plausible }) => plausible)).toHaveLength(keys.length);
  for (const one of draws.filter(({ plausible }) => plausible)) {
    const asked: number[] = [];
    const listening: Engine = {
      search: async (position, nodes) => {
        const finding = await engine.search(position, nodes);
        asked.push((finding!.score as { cp: number }).cp);
        return finding;
      },
    };
    const wrong = await wrongMoveFor(one, listening);
    const { score } = (await engine.search(wrong.position, 1))!;
    // What is good for the opponent is bad for the player.
    const better = asked.filter((cp) => cp < (score as { cp: number }).cp);
    expect(better.length).toBeLessThan(5);
  }
});
