// For tests: results, blunders and attempts at them, each with a time.
import { Chess } from 'chessops/chess';
import { pastBlundersIn, type FoundBlunder, type PastBlunder } from '../game/blunders';
import { entryVersion, type RecordedAttempt, type RecordedEntry } from '../game/entry';
import type { Game } from '../game/game';
import { allMoves, begin, kept, looked, play } from '../game/game.test-support';
import type { Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';

export const DAY = 24 * 60 * 60 * 1000;

/** Any point in time. */
export const START = Date.UTC(2026, 0, 1, 20);

/** What a player did with a puzzle, some days after the start. */
export function attempt(
  id: string,
  solved: boolean,
  days: number,
  { occasion = { kind: 'mixed', round: 'a' } as Occasion, rating = 1500 } = {},
): Recorded {
  return {
    ...occasion,
    version: 1,
    id: `${id} after ${days} days`,
    time: START + days * DAY,
    puzzle: { id, rating, deviation: 80, area: 'tactics' },
    solved,
    duration: 5000,
  };
}

/**
 * A game against opponent 3 whose third move was a blunder of White, some days after the start. The
 * position before it is the first of 400, or the one with this number. Then White gives up. The
 * engine may only have found the blunder after that.
 */
export function gameWithBlunder(
  id: string,
  days: number,
  position = 0,
  { isFoundLater = false } = {},
): RecordedEntry[] {
  const first = allMoves(Chess.default())[position % 20]!;
  const opened = play(begin('white', { opponent: { number: 3, version: 0 } }), first);
  const reply = allMoves(opened.line.position)[Math.floor(position / 20)]!;
  const [bad, best] = allMoves(play(opened, reply).line.position);
  const blundered = play(opened, `${reply} ${bad}`);
  const [answer] = allMoves(blundered.line.position);
  const look = (game: Game) => looked(game, { cp: 30, moves: best! }, { cp: 420, moves: answer! });
  const game = isFoundLater ? look(blundered.resign()) : look(blundered).resign();
  // It comes half a minute after the beginning.
  return kept(game, { id, from: START + days * DAY - 30_000 });
}

/** The blunder in such a game. */
export const blunder = (...game: Parameters<typeof gameWithBlunder>): PastBlunder =>
  pastBlundersIn(gameWithBlunder(...game))[0]!;

/** What a player did with this blunder, some days after the start. */
export const tried = (
  { game, position }: FoundBlunder,
  solved: boolean,
  days: number,
  round = 'a',
): RecordedAttempt => ({
  kind: 'attempt',
  version: entryVersion,
  id: `${game} after ${days} days`,
  game,
  after: 'whatever',
  time: START + days * DAY,
  position,
  round,
  solved,
  duration: 5000,
});
