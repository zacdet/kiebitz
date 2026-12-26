import type { Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { expect, test } from 'vitest';
import file from '../../content/puzzles/lichess.json?raw';
import type { Line } from '../board/line';
import { readPack } from '../exercise/puzzle';
import { motifs, type Sentence } from './motifs';
import { play } from './play.test-support';
import { why } from './why';

const puzzles = readPack(JSON.parse(file)).map(({ id, fen, moves, themes }) => {
  const solution = play(fen, moves.join(' '));
  // The last move is the player's.
  return { id, themes, solution: solution.first(), player: opposite(solution.position.turn) };
});

test('there is something to say about every puzzle that comes with the app', () => {
  for (const { id, themes, solution, player } of puzzles) {
    const { gain, motif, theme } = why(solution, player, themes);
    expect(gain, id).toBeDefined();
    expect(gain === 'mate', id).toBe(themes.includes('mate'));
    expect(motif ?? theme, id).toBeDefined();
  }
});

/** When the piece on a square is taken in the rest of a line. It may have moved before. */
function fallsAt(line: Line, square: Square): number | undefined {
  const next = line.forward();
  if (next === line) return undefined;
  const { from, to } = next.lastMove!;
  return to === square ? next.ply : fallsAt(next, from === square ? to : square);
}

test('the piece that a motif marks falls when it says so', () => {
  // These have a circle around another piece, or around the square where a pawn becomes a queen.
  const others: Sentence[] = [
    'givesMate',
    'giveMate',
    'getsThrough',
    'nobodyCanTakeBack',
    'cannotTakeBack',
  ];
  let fallen = 0;
  for (const { id, solution, player } of puzzles) {
    for (const { ply, says, marks, paysOff } of motifs(solution, player)) {
      const circle = marks.find((mark) => mark.kind === 'circle');
      if (!circle || others.includes(says)) continue;
      let line = solution;
      while (line.ply < ply) line = line.forward();
      expect(fallsAt(line, circle.square), `${id}, ${says}`).toBe(paysOff);
      if (paysOff !== undefined) fallen++;
    }
  }
  expect(fallen).toBeGreaterThan(200);
});
