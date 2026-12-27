import type { Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { packs } from '../../content/packs.test-support';
import type { Line } from '../board/line';
import { readPack, type Pack } from '../exercise/puzzle';
import { motifs } from './motifs';
import { play } from './play.test-support';
import { why } from './why';

const read = (pack: Pack) =>
  readPack(pack).map(({ fen, moves, ...puzzle }) => {
    const solution = play(fen, moves.join(' '));
    // The last move is the player's.
    return { ...puzzle, solution: solution.first(), player: opposite(solution.position.turn) };
  });

const lichess = [...packs].filter(([, { area }]) => area !== 'strategy');

describe.each(lichess)('the puzzles in %s', (_, pack) => {
  const puzzles = read(pack);

  test('there is something to say about every one of them', () => {
    for (const { id, area, themes, solution, player } of puzzles) {
      const { gain, motif, theme } = why(solution, player, { area, themes });
      expect(gain, id).toBeDefined();
      expect(gain === 'mate', id).toBe(themes.includes('mate'));
      // Whoever holds the balance has no advantage.
      expect(gain, id).not.toBe(themes.includes('equality') ? 'advantage' : 'equality');
      expect(motif ?? theme, id).toBeDefined();
    }
  });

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
    expect(fallen).toBeGreaterThan(10);
  });
});

test('every strategy puzzle that comes with the app has a theme, and the app says no more', () => {
  const puzzles = read(packs.get('strategy/strategy.json')!);
  for (const { id, area, themes, solution, player } of puzzles) {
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
