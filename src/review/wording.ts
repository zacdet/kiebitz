import type { Color } from 'chessops/types';
import type texts from '../i18n/en/review';
import type { Language } from '../i18n/language.svelte';
import { chanceFor } from './curve';
import { phaseAt, type Phase } from './phases';
import type { Review, Verdict } from './review';

/** What it takes to say something about a review. */
interface Words {
  t: typeof texts;
  names: Record<Phase, string>;
  percent: (share: number) => string;
}

/** What stands behind a move that counts like this, as in books and at Lichess. */
export const signs: Record<Verdict, string> = { inaccuracy: '?!', mistake: '?', blunder: '??' };

/** Says how much of a hundred something is, in whole numbers. */
export function asPercent(language: Language): (share: number) => string {
  const format = new Intl.NumberFormat(language, { style: 'percent' });
  return (share) => format.format(share / 100);
}

/** What the curve shows, for whoever cannot see it: how good it was at the end of every phase. */
export function describeCurve(
  { chances, phases: { middlegame, endgame } }: Pick<Review, 'chances' | 'phases'>,
  side: Color,
  { t, percent }: Omit<Words, 'names'>,
): string {
  const ends: [string, number | undefined][] = [
    [t.afterOpening, middlegame ?? endgame],
    [t.afterMiddlegame, middlegame === undefined ? undefined : endgame],
  ];
  const at = (text: string, ply: number) => {
    const chance = chances[ply];
    return chance === undefined ? [] : [fill(text, percent(chanceFor(side, chance)))];
  };
  const points = [
    // Before the first half-move, no phase can have come to its end.
    ...ends.flatMap(([text, ply]) => (ply ? at(text, ply) : [])),
    ...at(t.atEnd, chances.length - 1),
  ];
  return [t.chances, points.join(', ')].filter(Boolean).join(': ');
}

/** In which phase the game is after so many half-moves, and how good that is as far as is known. */
export function describePosition(
  { chances, phases }: Pick<Review, 'chances' | 'phases'>,
  ply: number,
  side: Color,
  { t, names, percent }: Words,
): string {
  const stands = describeChance(chances[ply], side, { t, percent });
  return [names[phaseAt(phases, ply)], stands].filter(Boolean).join(', ');
}

/** What the winning chances of White are for this side, as far as they are known. */
export const describeChance = (
  chance: number | undefined,
  side: Color,
  { t, percent }: Omit<Words, 'names'>,
): string => (chance === undefined ? '' : fill(t.stands, percent(chanceFor(side, chance))));

const fill = (text: string, chances: string): string => text.replace('{chances}', chances);
