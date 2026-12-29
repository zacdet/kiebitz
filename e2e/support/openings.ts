import type { KeptEntry } from '../../src/game/entry';
import { Game } from '../../src/game/game';
import { begin, play } from '../../src/game/game.test-support';
import { keptAs, reviewedGame } from './review';

/** These games as they come out of a file, one every day. */
const oneEveryDay = (...games: Game[]): KeptEntry[] =>
  games.flatMap((game, i) => keptAs(`g${i}`, game, Date.UTC(2026, 0, 1 + i)));

/** A game of White with these moves, and what has come of it. */
function played(moves: string, end: 'won' | 'drawn' | 'lost' | 'abandoned' = 'lost'): Game {
  const game = play(begin('white'), moves);
  if (end === 'lost') return game.resign();
  const ends = {
    won: { kind: 'end', by: 'checkmate', winner: 'white' },
    drawn: { kind: 'end', by: 'fiftyMoves' },
    abandoned: { kind: 'end', by: 'abandoned' },
  } as const;
  return Game.of([...game.entries, ends[end]]);
}

/** White has given up before the opening was over. */
const soonOver = played('e2e4 e7e5 f1c4 b8c6');

/**
 * Two games of White with the same opening, and one of Black. For the last two, Lichess says how they
 * stood when it was over: the chance of the player to win was 65 out of 100, and then 39.
 */
export const threeGames = oneEveryDay(
  soonOver,
  reviewedGame('white', 'zFkwejSe'),
  reviewedGame('black', 'yEj9aYTH'),
);

/** So many games of White that have all begun the same. */
export const gamesAlike = (count: number): KeptEntry[] =>
  oneEveryDay(...Array.from({ length: count }, () => soonOver));

const nimzoIndian = 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4';
const blumenfeld = 'd2d4 g8f6 c2c4 e7e6 g1f3 c7c5 d4d5 b7b5 d5e6 f7e6 c4b5 d7d5';

/**
 * Seven openings of White, more than the profile shows at first. No others have longer names than the
 * first two. And it takes more than one look to find all of them.
 */
export const manyGames = oneEveryDay(
  ...(['won', 'drawn', 'lost', 'abandoned'] as const).map((end) => played(nimzoIndian, end)),
  played(blumenfeld),
  played(blumenfeld),
  played(blumenfeld),
  soonOver,
  reviewedGame('white', 'zFkwejSe'),
  reviewedGame('white', 'R1bogXLb'),
  played('c2c4'),
  played('b2b4'),
  played('f2f4'),
  played('g2g4'),
);
