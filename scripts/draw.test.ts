import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { puzzles as all } from '../content/packs.test-support';
import type { Engine } from '../src/engine/engine';
import { belongsTo, exercises } from '../src/practice/exercises';
import {
  addDrawn,
  lineOf,
  draw,
  drawBlunders,
  drawMoves,
  usedBefore,
  wrongMoveFor,
  type Draw,
} from './draw';
import { blundersIn, type Game } from './games';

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

const idsOf = (draws: Draw[]) => draws.map(({ puzzle }) => puzzle.id);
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
  const then = addDrawn(before, '21', idsOf(first));
  const second = draw(puzzles, '22', 34, usedBefore(then, '22'));
  const drawn = new Set(first.map(({ puzzle }) => puzzle.id));
  for (const { puzzle } of second) expect(drawn).not.toContain(puzzle.id);

  const now = addDrawn(then, '22', idsOf(second));
  expect(ids(draw(puzzles, '21', 34, usedBefore(now, '21')))).toEqual(ids(first));
  expect(ids(draw(puzzles, '22', 34, usedBefore(now, '22')))).toEqual(ids(second));
  expect(addDrawn(now, '21', idsOf(first)), 'nothing stands there twice').toBe(now);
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

describe('blunders from games', () => {
  /** 300 games between players of any strength, some of them with several blunders on both sides. */
  const games = Array.from({ length: 300 }, (_, i): Game => {
    const evaluations = Array.from(
      { length: 20 },
      (_, ply) => ((i * 7 + ply * ply) % 5) * 150 - 300,
    );
    return {
      id: `game${`${i}`.padStart(4, '0')}`,
      elo: { white: 700 + ((i * 37) % 1700), black: 700 + ((i * 91) % 1700) },
      moves: evaluations.map((cp) => ({ san: 'e4', score: { cp } })),
    };
  });

  const places = (count: number, seed = 'a', from = games) =>
    drawBlunders(from, seed, count).map(({ game, ply }) => `${game.id} ${ply}`);

  test('the same seed always draws the same, in whatever order the games come', () => {
    expect(places(60, 'a', games.toReversed())).toEqual(places(60));
    expect(places(30)).toEqual(places(60).slice(0, 30));
    expect(places(60, 'b')).not.toEqual(places(60));
  });

  test('it draws equally from weak, average and strong players, by who has blundered', () => {
    const elos = drawBlunders(games, 'a', 90).map(
      ({ game, ply }) => game.elo[ply % 2 ? 'black' : 'white'],
    );
    expect(elos.filter((elo) => elo < 1200)).toHaveLength(30);
    expect(elos.filter((elo) => elo >= 1200 && elo < 1800)).toHaveLength(30);
    expect(elos.filter((elo) => elo >= 1800)).toHaveLength(30);
  });

  test('it draws any blunder of a game, but only one, and only blunders', () => {
    const draws = drawBlunders(games, 'a', 120);
    expect(new Set(draws.map(({ game }) => game.id)).size).toBe(120);
    for (const { game, ply } of draws) expect(blundersIn(game)).toContain(ply);
    const isFirst = ({ game, ply }: (typeof draws)[number]) => blundersIn(game)[0] === ply;
    expect(draws.filter(isFirst).length).toBeLessThan(100);
  });

  test('it leaves out games that were used before', () => {
    const used = new Set(drawBlunders(games, 'a', 60).map(({ game }) => game.id));
    for (const { game } of drawBlunders(games, 'a', 60, used)) expect(used).not.toContain(game.id);
  });

  test('it says so if there are not enough', () => {
    expect(() => drawBlunders(games, 'a', 600)).toThrow('not enough');
  });
});

describe('moves from games', () => {
  /** 90 games between players of any strength, some of them long and some of them short. */
  const games = Array.from({ length: 90 }, (_, i): Game => ({
    id: `game${`${i}`.padStart(4, '0')}`,
    elo: { white: 700 + ((i * 37) % 1700), black: 700 + ((i * 91) % 1700) },
    moves: Array.from({ length: i % 2 ? 90 : 10 }, () => ({ san: 'e4' })),
  }));

  const places = (count: number, seed = 'a', from = games) =>
    drawMoves(from, seed, count).map(({ game, ply }) => `${game.id} ${ply}`);

  test('the same seed always draws the same, in whatever order the games come', () => {
    expect(places(60, 'a', games.toReversed())).toEqual(places(60));
    expect(places(30)).toEqual(places(60).slice(0, 30));
    expect(places(60, 'b')).not.toEqual(places(60));
  });

  test('it draws equally from weak, average and strong players, by who moves', () => {
    const draws = drawMoves(games, 'a', 60);
    const isIn = (from: number, to: number) =>
      draws.filter(({ game, ply }) => {
        const elo = game.elo[ply % 2 ? 'black' : 'white'];
        return elo >= from && elo < to;
      });
    expect(isIn(0, 1200)).toHaveLength(20);
    expect(isIn(1200, 1800)).toHaveLength(20);
    expect(isIn(1800, 4000)).toHaveLength(20);
  });

  test('every move has the same chance, but there is only one from each game', () => {
    const draws = drawMoves(games, 'a', 45);
    expect(new Set(draws.map(({ game }) => game.id)).size).toBe(45);
    // Nine of ten moves are from the long games.
    const long = draws.filter(({ game }) => game.moves.length === 90);
    expect(long.length).toBeGreaterThan(33);
    const late = long.filter(({ ply }) => ply >= 45);
    expect(late.length).toBeGreaterThan(10);
    expect(late.length).toBeLessThan(long.length - 10);
  });

  test('it leaves out games that were used before', () => {
    const used = new Set(drawMoves(games, 'a', 30).map(({ game }) => game.id));
    for (const { game } of drawMoves(games, 'a', 30, used)) expect(used).not.toContain(game.id);
  });
});

test('the game up to a blunder, with the move of the opponent before it', () => {
  const moves = ['f3', 'e5', 'g4', 'Qh4#'].map((san) => ({ san }));
  const game = { id: 'aaaaaaaa', elo: { white: 1100, black: 1850 }, moves };
  const line = lineOf({ game, ply: 2, strength: 0 });
  expect([line.back().lastMove!, line.lastMove!].map(makeUci)).toEqual(['e7e5', 'g2g4']);
  expect(line.first().ply).toBe(0);
  expect(line.last()).toBe(line);
});
