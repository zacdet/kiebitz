import { expect, test } from 'vitest';
import type { Score } from '../../src/engine/engine';
import { write } from './ask';

test('what the engine finds for the side to move is written down for White', () => {
  const found = (score: Score) => ({ score, moves: [] });
  expect(write(found({ cp: 31 }), 'white')).toBe('31');
  expect(write(found({ cp: 31 }), 'black')).toBe('-31');
  expect(write(found({ cp: 0 }), 'black')).toBe('0');
  expect(write(found({ mate: 4 }), 'white')).toBe('#4');
  expect(write(found({ mate: 4 }), 'black')).toBe('#-4');
  expect(write(undefined, 'white')).toBe('?');
});
