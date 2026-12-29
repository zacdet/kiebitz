/**
 * When a line for pressure is of any use. All of this was written down before anybody had drawn one
 * for the games in `games.ts`, so it must not change any more, whatever the pictures show.
 */
import type { Color } from 'chessops/types';
import type { Pressure } from './fading';
import type { Condition } from './games';

/** In ordinary games, both sides are within the band for so much of the time. */
const ORDINARY = 5 / 6;

/** The pressure of a side is to be seen if it is beyond the band three times as often as usual. */
const SEEN = 1 / 2;

/** There is hardly anything to be seen if both sides together are beyond it a third as often. */
const BARELY = 1 / 9;

/** What there is to see where it matters. */
export interface Judgement {
  /** How often each side is beyond the band. */
  beyond: Record<Color, number>;
  /** Whether that is as it has to be. */
  isMet: boolean;
}

/** How hard a side presses in these ordinary games as long as nothing special happens. */
export function bandOf(games: readonly Pressure[]): number {
  const all = games.flatMap(({ white, black }) => [...white.slice(1), ...black.slice(1)]);
  return all.sort((a, b) => a - b)[Math.ceil(ORDINARY * all.length) - 1]!;
}

export function judge(pressure: Pressure, band: number, condition: Condition): Judgement {
  const [from, to] = condition === 'quiet' ? [1, Infinity] : [condition.from, condition.to];
  const share = (side: Color) => {
    const part = pressure[side].slice(from, to + 1);
    return part.filter((value) => value > band).length / part.length;
  };
  const beyond = { white: share('white'), black: share('black') };
  const isMet =
    condition === 'quiet' ? beyond.white + beyond.black <= BARELY : beyond[condition.side] >= SEEN;
  return { beyond, isMet };
}

/**
 * How much of these ordinary games meets a condition anyway: of the games, or of all stretches in them
 * that are as long as the one that matters. The less it is, the more it says when a game meets it.
 */
export function shareOf(games: readonly Pressure[], band: number, condition: Condition): number {
  const judged = games.flatMap((game) => {
    if (condition === 'quiet') return judge(game, band, condition);
    const { side, from, to } = condition;
    const length = to - from + 1;
    return game.white
      .slice(length)
      .map((_, i) => judge(game, band, { side, from: i + 1, to: i + length }));
  });
  return judged.filter(({ isMet }) => isMet).length / judged.length;
}
