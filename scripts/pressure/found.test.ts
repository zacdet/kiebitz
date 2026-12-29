import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import cases from '../../src/review/cases.json';
import { lineOf } from '../../src/review/cases.test-support';
import { movedAgain } from './again';
import written from './found.json';
import { examples, readMoves } from './games';

const examplesByName = Object.entries(written.examples).map(([name, found]) => {
  const { moves } = examples.find((example) => example.name === name)!;
  return { name, found, game: readMoves(moves) };
});
const ordinary = Object.entries(written.ordinary).map(([name, found]) => ({
  name,
  found,
  game: lineOf(cases.find(({ game }) => game === name)!),
}));

test('the engine was asked about all six games, and none of them counts as an ordinary one', () => {
  expect(examplesByName.map(({ name }) => name)).toEqual(examples.map(({ name }) => name));
  const drawn = examples.map(({ moves }) => readMoves(moves).rest.map(makeUci).join(' '));
  expect(ordinary.filter(({ game }) => drawn.includes(game.rest.map(makeUci).join(' ')))).toEqual(
    [],
  );
});

describe.each([...examplesByName, ...ordinary])('$name', ({ game, found }) => {
  const positions = game
    .steps()
    .slice(1)
    .map(({ position }) => position);

  test('has something for every half-move, except where nobody can tell', () => {
    const isUnknown = (one: string) => one.split(' ').map((score) => score === '?');
    expect(isUnknown(found.played)).toEqual(positions.map((position) => position.isEnd()));
    expect(isUnknown(found.again)).toEqual(
      positions.map((position) => position.isCheck() || movedAgain(position).isEnd()),
    );
  });
});
