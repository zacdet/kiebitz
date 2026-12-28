import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { Line } from '../src/board/line';
import type { ComparingEngine } from '../src/engine/engine';
import { engineThat, move } from '../src/game/game.test-support';
import { opponents } from '../src/game/opponents';
import { contestants, fingerprint, fingerprints, habitsIn, moveBy, playGame } from './test-games';

const lineAt = (fen: string) => Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap());

describe('the program that thinks no further than one move', () => {
  const noEngine = engineThat(() => Promise.reject(new Error('It never asks the engine')));

  /** How often it makes each move, with so many lots. */
  async function plays(fen: string, lots: number): Promise<Record<string, number>> {
    const times: Record<string, number> = {};
    for (let i = 0; i < lots; i++) {
      const uci = makeUci(await moveBy('oneMove', lineAt(fen), `game ${i}`, noEngine));
      times[uci] = (times[uci] ?? 0) + 1;
    }
    return times;
  }

  test('gives mate, even if it could take a queen instead', async () => {
    expect(await plays('6k1/5p1p/5P1Q/8/2q5/1P6/8/6K1 w - - 0 1', 20)).toEqual({ h6g7: 20 });
  });

  test('otherwise takes the most valuable piece, with whatever can take it', async () => {
    // A rook, which two pieces can take, and a knight
    const times = await plays('4k3/8/8/2r1n3/1P1Q1P2/8/8/4K3 w - - 0 1', 200);
    expect(Object.keys(times).sort()).toEqual(['b4c5', 'd4c5']);
    // That one of them is off by more than 30 happens once in 40,000.
    expect(Math.abs(times.b4c5! - 100)).toBeLessThan(30);
    // In passing, a pawn is worth as much as anywhere else.
    expect(await plays('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 20)).toEqual({ e5d6: 20 });
  });

  test('otherwise makes any move, one as often as the other', async () => {
    const times = await plays('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 900);
    expect(Object.keys(times).sort()).toEqual(
      ['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n', 'e1d1', 'e1f1', 'e1d2', 'e1e2', 'e1f2'].sort(),
    );
    // That one of the nine is off by more than 40 happens once in 5,000.
    for (const count of Object.values(times)) expect(Math.abs(count - 100)).toBeLessThan(40);
  });
});

describe('a test game', () => {
  /** An engine that knows a whole game by heart, and how far ahead it was to look each time. */
  function knowing(game: string) {
    const moves = game.split(' ').map(move);
    const depths: (number | undefined)[] = [];
    const engine = engineThat(async (line, _count, _nodes, _signal, depth) => {
      depths.push(depth);
      return [{ score: { cp: 0 }, moves: [moves[(line as Line).ply]!] }];
    });
    return { engine, depths };
  }

  test('goes on until mate, and both sides choose their moves in their own way', async () => {
    const moves = 'f2f3 e7e5 g2g4 d8h4';
    const { engine, depths } = knowing(moves);
    expect(await playGame(8, 1, 'a', engine)).toEqual({ moves, winner: 'black' });
    // The strongest looks as far ahead as it gets, and the weakest up to the reply.
    expect(depths).toEqual([undefined, 2, undefined, 2]);
  });

  test('has no winner if it is a draw, and knows how to castle', async () => {
    const moves = 'e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1 e8g8 f1e1 f8e8 e1f1 e8f8 f1e1 f8e8 e1f1 e8f8';
    const { engine } = knowing(moves);
    expect(await playGame(8, 8, 'a', engine)).toEqual({ moves });
  });
});

describe('the habits of both sides', () => {
  test('whether they take back where that wins a piece', () => {
    const spanish = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6';
    // Black takes back at once, and White does the same with a bishop that has taken a pawn.
    const both = habitsIn(`${spanish} d7c6 h2h3 c8h3 g2h3`);
    expect(both.black.takesBack).toEqual({ could: 1, did: 1 });
    expect(both.white.takesBack).toEqual({ could: 1, did: 1 });
    // Taking the bishop a move later is no longer taking back, and White cannot take anything.
    const late = habitsIn(`${spanish} a6a5 a2a3 d7c6 a3a4`);
    expect(late.black.takesBack).toEqual({ could: 1, did: 0 });
    expect(late.white.takesBack).toEqual({ could: 0, did: 0 });
    // A pawn is not a piece.
    expect(habitsIn('e2e4 d7d5 e4d5 d8d5').black.takesBack).toEqual({ could: 0, did: 0 });
  });

  test('whether they leave the queen to be taken in their first ten moves', () => {
    const queens = (moves: string) => {
      const { white, black } = habitsIn(moves);
      return [white.leavesQueen, black.leavesQueen];
    };
    expect(queens('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6')).toEqual([false, true]);
    expect(queens('e2e4 d7d5 e4d5 d8d5 b1c3 d5a5')).toEqual([false, false]);
    // Nobody loses anything when the queens are exchanged.
    expect(queens('e2e4 e7e5 d2d4 e5d4 d1d4 b8c6 d4e3 d7d5 e4d5 d8e7 e3e7 f8e7')).toEqual([
      false,
      false,
    ]);
    // Both give the queen away for a pawn, first on the tenth move and then on the eleventh.
    const six = 'a2a3 a7a6 a3a4 a6a5 b2b3 b7b6 b3b4 b6b5 c2c3 c7c6 h2h3 h7h6';
    const white = 'e2e4 e7e5 d1f3 d7d6 h3h4 h6h5 f3f7 e8f7';
    const black = 'e2e4 e7e5 d2d3 d8f6 h3h4 h6h5 d3d4 f6f2 e1f2';
    expect(queens(`${six} ${white}`)).toEqual([true, false]);
    expect(queens(`${six} ${black}`)).toEqual([false, true]);
    expect(queens(`${six} g2g3 g7g6 ${white}`)).toEqual([false, false]);
    expect(queens(`${six} g1f3 g8f6 f3g1 f6g8 ${black}`)).toEqual([false, false]);
  });
});

// They take a second or two, and several on GitHub.
describe('a fingerprint', { timeout: 30_000 }, () => {
  test('is always the same, and everybody has another one', async () => {
    const all = await fingerprints();
    expect(await fingerprint(5)).toBe(all[5]);
    // The eight opponents, and two others to compare them with
    expect(new Set(Object.values(all)).size).toBe(10);
  });

  test('changes with every setting, even if nobody plays differently because of it', async () => {
    const same: typeof moveBy = async () => move('a2a3');
    const all = await Promise.all(contestants.map((who) => fingerprint(who, same)));
    expect(new Set(all).size).toBe(10);
  });

  test('changes as soon as an opponent asks the engine something else', async () => {
    type Question = Parameters<ComparingEngine['bestMoves']>;
    const asking =
      (change: (...question: Question) => Question): typeof moveBy =>
      (who, line, lot, engine) =>
        moveBy(who, line, lot, {
          ...engine,
          bestMoves: (...question) => engine.bestMoves(...change(...question)),
        });
    const own = await fingerprint(5);
    expect(
      await fingerprint(
        5,
        asking((...question) => question),
      ),
    ).toBe(own);
    const changes: ((...question: Question) => Question)[] = [
      // About a position, but not how it came about
      (line, ...others) => [(line as Line).position, ...others],
      (line, count, ...others) => [line, count + 1, ...others],
      (line, count, nodes, ...others) => [line, count, nodes + 1, ...others],
      (line, count, nodes, signal, depth) => [line, count, nodes, signal, depth! + 1],
    ];
    for (const change of changes) {
      expect(await fingerprint(5, asking(change)), `${change}`).not.toBe(own);
    }
  });

  test('changes as soon as an opponent makes other moves', async () => {
    // As if every game had another lot
    const plays: typeof moveBy = (who, line, lot, engine) => moveBy(who, line, `${lot}!`, engine);
    expect(await fingerprint(5, plays)).not.toBe(await fingerprint(5));
  });

  test('changes as soon as an opponent overlooks a mate, whoever gives it', async () => {
    const overlooking =
      (sign: number): typeof moveBy =>
      (who, line, lot, engine) =>
        moveBy(who, line, lot, {
          ...engine,
          bestMoves: async (...question) =>
            (await engine.bestMoves(...question)).map((one) =>
              'mate' in one.score && Math.sign(one.score.mate) === sign
                ? { ...one, score: { cp: 0 } }
                : one,
            ),
        });
    for (const [i] of opponents.entries()) {
      const own = await fingerprint(i + 1);
      expect(await fingerprint(i + 1, overlooking(1)), `${i + 1} gives mate`).not.toBe(own);
      expect(await fingerprint(i + 1, overlooking(-1)), `${i + 1} is mated`).not.toBe(own);
    }
  });
});
