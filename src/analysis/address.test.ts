import { makeFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import { play } from '../why/play.test-support';
import { addressOf, positionAt } from './address';

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ruyLopez = play(start, 'e2e4 e7e5 g1f3 b8c6 f1b5').position;

const fenAt = (part?: string) => makeFen(positionAt(part).toSetup());

test('a position has an address, and the analysis board begins with it', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
  const address = `#analysis/${fen.replaceAll(' ', '_')}`;
  expect(addressOf(ruyLopez)).toBe(address);
  // The app cuts off everything up to the first slash.
  expect(fenAt(address.slice('#analysis/'.length))).toBe(fen);
});

test.each([
  ['nothing', undefined],
  ['something else', 'zugzwang'],
  ['no kings', '8/8/8/8/8/8/8/8_w_-_-_0_1'],
  ['the side in check has just moved', '4k3/8/8/8/8/8/4R3/4K3_w_-_-_0_1'],
  // The engine refuses these.
  ['nine pawns', '4k3/8/8/8/8/P7/PPPPPPPP/4K3_w_-_-_0_1'],
  ['three knights and all the pawns', '4k3/8/8/8/8/N7/PPPPPPPP/RNBQKBNR_w_KQ_-_0_1'],
  ['ten queens', '4k3/qqqqqqqq/qq6/8/8/8/8/4K3_w_-_-_0_1'],
])('with %s, it begins like a game', (_, part) => {
  expect(fenAt(part)).toBe(start);
});

test('pawns may have become other pieces', () => {
  const fen = '4k3/qqqqqqqq/q7/8/8/N7/PPPPPPP1/RNBQKBNR w KQ - 0 1';
  expect(fenAt(fen.replaceAll(' ', '_'))).toBe(fen);
});
