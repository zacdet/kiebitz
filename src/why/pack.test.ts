import type { Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { expect, test } from 'vitest';
import lichess from '../../content/puzzles/lichess.json?raw';
import strategy from '../../content/strategy/strategy.json?raw';
import type { Line } from '../board/line';
import { readPack } from '../exercise/puzzle';
import { motifs } from './motifs';
import { play } from './play.test-support';
import { why } from './why';

const read = (file: string) =>
  readPack(JSON.parse(file)).map(({ fen, moves, ...puzzle }) => {
    const solution = play(fen, moves.join(' '));
    // The last move is the player's.
    return { ...puzzle, solution: solution.first(), player: opposite(solution.position.turn) };
  });
const puzzles = read(lichess);

test('there is something to say about every puzzle from Lichess that comes with the app', () => {
  for (const { id, area, themes, solution, player } of puzzles) {
    const { gain, motif, theme } = why(solution, player, { area, themes });
    expect(gain, id).toBeDefined();
    expect(gain === 'mate', id).toBe(themes.includes('mate'));
    expect(motif ?? theme, id).toBeDefined();
  }
});

test('every strategy puzzle that comes with the app has a theme, and the app says no more', () => {
  for (const { id, area, themes, solution, player } of read(strategy)) {
    // Each on its own. Otherwise another one could hide that the app does not know its name.
    for (const theme of themes) {
      expect(why(solution, player, { area, themes: [theme] }), id).toEqual({ theme });
    }
  }
});

/** When the piece on a square is taken in the rest of a line. It may have moved before. */
function fallsAt(line: Line, square: Square): number | undefined {
  const next = line.forward();
  if (next === line) return undefined;
  const { from, to } = next.lastMove!;
  return to === square ? next.ply : fallsAt(next, from === square ? to : square);
}

test('the piece that falls by a motif falls when it says so', () => {
  let fallen = 0;
  for (const { id, solution, player } of puzzles) {
    for (const { ply, says, falls, paysOff } of motifs(solution, player)) {
      if (falls === undefined) continue;
      // Where nobody can take back, it has just fallen when one can see why.
      const from = paysOff === ply ? ply - 1 : ply;
      let line = solution;
      while (line.ply < from) line = line.forward();
      expect(fallsAt(line, falls), `${id}, ${says}`).toBe(paysOff);
      if (paysOff !== undefined) fallen++;
    }
  }
  expect(fallen).toBeGreaterThan(200);
});
