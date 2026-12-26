import { opposite } from 'chessops/util';
import { expect, test } from 'vitest';
import file from '../../content/puzzles/lichess.json?raw';
import { readPack } from '../exercise/puzzle';
import { play } from './play.test-support';
import { why } from './why';

test('there is something to say about every puzzle that comes with the app', () => {
  for (const { id, fen, moves, themes } of readPack(JSON.parse(file))) {
    const solution = play(fen, moves.join(' '));
    // The last move is the player's.
    const player = opposite(solution.position.turn);
    const { gain, motif, theme } = why(solution.first(), player, themes);
    expect(gain, id).toBeDefined();
    expect(gain === 'mate', id).toBe(themes.includes('mate'));
    expect(motif ?? theme, id).toBeDefined();
  }
});
