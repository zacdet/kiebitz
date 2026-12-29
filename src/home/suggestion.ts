import { measuredAreas } from '../exercise/puzzle';
import type { Supply } from '../exercise/supply';
import type { FromGames, Played } from '../game/past-blunders';
import { exercises, type ExerciseKey } from '../practice/exercises';
import { dueNow, mistakes, type Mistake } from '../practice/mistakes';
import { expectedShare, mistakesRound } from '../practice/rounds';
import { standing } from '../practice/standing';
import { barsOf, fromWeakest, isCompared, isWeaker, type Compared } from '../profile/bars';
import type { Recorded } from '../progress/progress';
import type { Area } from '../progress/result';
import { assess, type Profile } from '../rating/rating';
import { isTestDue, testSoFar } from '../session/placement';
import { playedRounds, type PlayedRound } from '../session/played';
import { strategyMisfit } from '../session/round';
import { nextGame, type NextGame } from './next-game';

/** The single next thing the start page offers, a round or a game, and why. */
export type Suggestion =
  /** The placement test. If it has begun, that many of its puzzles are left. */
  | { kind: 'test'; left?: number }
  /** A mixed round, because the last round was practice. */
  | { kind: 'mixed' }
  /** What the player has missed, because so much of that is due, from rounds and from games. */
  | { kind: 'mistakes'; due: number }
  | NextGame
  | ({ kind: 'exercise'; exercise: ExerciseKey } & Focus);

/** The area an exercise comes from, and why. */
type Focus = { area: Area } & (
  | {
      why:
        /** There are too few results to compare the areas. */
        | 'fewResults'
        /** It is every third one, as long as its puzzles suit the player. It cannot be compared. */
        | 'strategy'
        /** It looks weakest, but there is no word for it on the profile yet. */
        | 'looksWeakest'
        /** It looks weakest, and that is what the profile says about it. */
        | 'probablyWeaker'
        | 'weakness';
    }
  /** This one would be next, but it went well twice. */
  | { why: 'change'; from: Compared }
);

/** An exercise that was played. */
interface Practised {
  /** Not there if only a newer version of the app knows the exercise. */
  area?: Area;
  /** How many more of the puzzles that were played were solved than was to be expected. */
  extra: number;
}

/** From how many of them on it is worth it to go through the mistakes that are due. */
const WORTHWHILE = 5;

/**
 * From how many results in each area on they are compared. With fewer, chance would decide, and not
 * the player: an area without any would count as average.
 */
const ENOUGH = 6;

/**
 * How many more puzzles than was to be expected have to be solved in two exercises until their area
 * takes a break: usually that means 14 of 20 instead of 12. Such a player is probably better by now
 * than the rating says, which takes a while to follow.
 */
const EXTRA = 2;

/**
 * What is next. `look` finds all games and what the player has done about their blunders from them.
 * If nobody can look at the moment, it is a round. `lookThrough` finds the blunders in the games. As
 * that may take longer than all the rest, it only does so when no game is next and the last round was
 * no practice.
 */
export async function suggest(
  results: readonly Recorded[],
  now: number,
  supply: Supply,
  look: () => Promise<Played | undefined> = async () => undefined,
  lookThrough: (played?: Played) => Promise<FromGames> = async () => ({
    blunders: [],
    attempts: [],
  }),
): Promise<Suggestion> {
  if (isTestDue(results)) {
    const test = testSoFar(results);
    return { kind: 'test', left: test && test.round.length - test.done };
  }
  // The last one played is the one with the latest result, whichever began last.
  const rounds = playedRounds(results).toSorted((a, b) => a.end - b.end);
  const played = await look();
  const game = played && nextGame(rounds, results, played, now);
  if (game) return game;
  if (rounds.at(-1)!.kind === 'exercise') return { kind: 'mixed' };
  // A round of mistakes that had nothing but blunders has left no result, but it was practice as well.
  const fromGames = await lookThrough(played);
  const last = fromGames.attempts.at(-1)?.time ?? 0;
  const isOlder = (round?: PlayedRound<Recorded>) => (round?.results.at(-1)!.time ?? 0) < last;
  if (isOlder(rounds.at(-1))) return { kind: 'mixed' };
  const practised = rounds.filter((round) => round.kind === 'exercise');
  if (practised.at(-1)?.exercise !== 'mistakes' && !isOlder(practised.at(-1))) {
    const due = dueNow(mistakes(results, fromGames), now);
    if (due.length >= WORTHWHILE && (await canRepeat(due, supply))) {
      return { kind: 'mistakes', due: due.length };
    }
  }
  const others = practised
    .filter(({ exercise }) => exercise !== 'mistakes')
    .map(({ exercise: name, results }): Practised => {
      const exercise = exercises.find(({ key }) => key === name);
      if (!exercise) return { extra: 0 };
      const solved = results.filter(({ solved }) => solved).length;
      return { area: exercise.area, extra: solved - results.length * expectedShare(exercise) };
    });
  const focus = focusFor(assess(results), others);
  return { kind: 'exercise', exercise: leastPractised(focus.area, results), ...focus };
}

/**
 * Whether there is a round of these mistakes. A blunder is enough for one. If there are only puzzles,
 * maybe a newer version of the app knows them and this one does not, or they cannot be loaded without
 * the internet.
 */
const canRepeat = async (due: readonly Mistake[], supply: Supply): Promise<boolean> =>
  due.some((mistake) => 'blunder' in mistake) ||
  mistakesRound(due, 'any', supply).then(Boolean, () => false);

function focusFor(profile: Profile, practised: readonly Practised[]): Focus {
  const canCompare = measuredAreas.every((area) => profile[area].count >= ENOUGH);
  const [last, lastButOne] = practised.toReversed();
  const isThird = lastButOne && last?.area !== 'strategy' && lastButOne.area !== 'strategy';
  if (canCompare && isThird && !strategyMisfit(profile.overall.rating)) {
    return { area: 'strategy', why: 'strategy' };
  }
  const areas = fromWeakest(profile);
  const next = canCompare ? areas[0]! : 'tactics';
  if (next === wentWell(practised)) {
    return { area: areas.find((area) => area !== next)!, why: 'change', from: next };
  }
  if (!canCompare) return { area: next, why: 'fewResults' };
  const { word } = barsOf(profile)[next];
  return { area: next, why: isWeaker(word) ? word : 'looksWeakest' };
}

/**
 * The area of the last two exercises, if it was the same one and both together went well. Only those
 * from areas that can look weakest count: the others have a turn of their own in between.
 */
function wentWell(practised: readonly Practised[]): Area | undefined {
  const [last, lastButOne] = practised.filter(({ area }) => isCompared(area)).toReversed();
  if (!last || !lastButOne || last.area !== lastButOne.area) return undefined;
  return last.extra + lastButOne.extra >= EXTRA ? last.area : undefined;
}

/** The exercise of an area with the fewest attempts, and between equal ones the first in the list. */
function leastPractised(area: Area, results: readonly Recorded[]): ExerciseKey {
  const inArea = exercises.filter((exercise) => exercise.area === area);
  const attempts = inArea.map(({ key }) => ({ key, tried: standing(key, results).tried }));
  return attempts.reduce((least, next) => (next.tried < least.tried ? next : least)).key;
}
