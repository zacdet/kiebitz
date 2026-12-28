import { describe, expect, test } from 'vitest';
import { decide } from './decide';
import { CLASSES } from './net';

const start = `rnbqkbnrpppppppp${'.'.repeat(32)}PPPPPPPPRNBQKBNR`;
// From the upper left corner on, as White sees it
const [a8, d8, e8, d6, e6, f6, h1] = [0, 3, 4, 19, 20, 21, 63];

/**
 * A look at the start of a game, in which the net is certain of everything but these squares. For
 * those it says how likely some of the pieces are.
 */
function look(unclear: Record<number, Partial<Record<string, number>>> = {}): Float32Array {
  const shares = [...start].map((letter, square) => {
    const here = unclear[square] ?? { [letter]: 1 };
    return [...CLASSES].map((piece) => here[piece] ?? 0);
  });
  return Float32Array.from(shares.flat());
}

describe('what stands on a square', () => {
  test('is what is likeliest, but not certain if something else might stand there', () => {
    const { pieces, unsure } = decide([
      look({ [d6]: { '.': 0.84, P: 0.16 }, [e6]: { '.': 0.86, P: 0.14 } }),
    ]);
    expect(pieces).toBe(start);
    expect(unsure).toEqual([d6]);
  });

  test('has to be certain every time the net looks', () => {
    expect(decide([look(), look({ [d6]: { '.': 0.6, P: 0.4 } }), look()]).unsure).toEqual([d6]);
  });

  test('is no pawn at the edge', () => {
    const { pieces, unsure } = decide([
      look({ [a8]: { p: 0.9, r: 0.1 }, [h1]: { P: 0.9, R: 0.1 } }),
    ]);
    expect(pieces).toBe(start);
    expect(unsure).toEqual([a8, h1]);
  });

  test('is a king only once for each side, where that is likeliest', () => {
    const { pieces, unsure } = decide([look({ [d8]: { k: 0.9, q: 0.1 } })]);
    expect(pieces).toBe(start);
    expect(unsure).toEqual([d8]);
  });

  test('is the king that is missing, if that is likely at all', () => {
    const found = decide([look({ [e8]: { '.': 0.97, k: 0.03 } })]);
    expect(found).toEqual({ pieces: start, unsure: [e8], isUnusual: false });
    const { pieces, unsure } = decide([look({ [e8]: { '.': 0.99, k: 0.01 } })]);
    expect(pieces[e8]).toBe('.');
    expect(unsure).toEqual([]);
  });

  test('is no king if there is nothing else on the board', () => {
    const nothing = Array.from({ length: 64 }, () => ({ '.': 0.95, k: 0.05 }));
    expect(decide([look(nothing)])).toMatchObject({ pieces: '.'.repeat(64), unsure: [] });
  });
});

const maybe = { '.': 0.7, P: 0.3 };

test.each([
  ['the board at the start is none', {}, false],
  ['neither is one with two unsure squares', { [d6]: maybe, [e6]: maybe }, false],
  ['but one with three of them is', { [d6]: maybe, [e6]: maybe, [f6]: maybe }, true],
  ['and one without a king', { [e8]: { '.': 1 } }, true],
  ['with two queens', { [d6]: { q: 1 } }, true],
  ['or with nine pawns', { [d6]: { P: 1 } }, true],
])('an unusual board: %s', (_, unclear, isUnusual) => {
  expect(decide([look(unclear)]).isUnusual).toBe(isUnusual);
});
