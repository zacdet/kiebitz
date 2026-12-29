import { describe, expect, test } from 'vitest';
import { drawCurve, plyAt } from './curve';

describe('the curve', () => {
  test('has the best for its side at the top, and every half-move takes as much room', () => {
    const chances = [50, 60, 40, 100, 0];
    expect(drawCurve(chances, 'white').stretches).toEqual([
      [
        { x: 0, y: 50 },
        { x: 25, y: 40 },
        { x: 50, y: 60 },
        { x: 75, y: 0 },
        { x: 100, y: 100 },
      ],
    ]);
    const black = drawCurve(chances, 'black').stretches[0]!;
    expect(black.map(({ y }) => y)).toEqual([50, 60, 40, 100, 0]);
  });

  test('is open wherever nobody knows the chances so far', () => {
    const { stretches } = drawCurve([50, 60, undefined, undefined, 40, undefined], 'white');
    expect(stretches.map((points) => points.map(({ x }) => x))).toEqual([[0, 20], [80]]);
    expect(drawCurve([undefined, undefined], 'white').stretches).toEqual([]);
  });

  test('is a single point if nobody has moved', () => {
    expect(drawCurve([51], 'white').stretches).toEqual([[{ x: 0, y: 49 }]]);
  });
});

describe('the phases', () => {
  const chances = Array.from({ length: 41 }, () => 50);

  test('share the room by how long they are', () => {
    expect(drawCurve(chances, 'white', { middlegame: 10, endgame: 30 }).phases).toEqual([
      { phase: 'opening', from: 0, to: 25 },
      { phase: 'middlegame', from: 25, to: 75 },
      { phase: 'endgame', from: 75, to: 100 },
    ]);
  });

  test('are only there if the game has got to them', () => {
    expect(drawCurve(chances, 'white', {}).phases).toEqual([
      { phase: 'opening', from: 0, to: 100 },
    ]);
    expect(drawCurve(chances, 'white', { endgame: 20 }).phases).toEqual([
      { phase: 'opening', from: 0, to: 50 },
      { phase: 'endgame', from: 50, to: 100 },
    ]);
  });

  test('begin with the one in which the game has begun', () => {
    expect(drawCurve(chances, 'white', { endgame: 0 }).phases).toEqual([
      { phase: 'endgame', from: 0, to: 100 },
    ]);
  });
});

test('the mouse always points to the nearest position', () => {
  expect([0, 0.12, 0.13, 0.5, 0.88, 1].map((share) => plyAt(share, 4))).toEqual([0, 0, 1, 2, 4, 4]);
  // It may be a little outside.
  expect([-0.2, 1.2].map((share) => plyAt(share, 4))).toEqual([0, 4]);
});
