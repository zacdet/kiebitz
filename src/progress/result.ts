/** The five parts of the game a player is assessed in. */
const areas = ['tactics', 'calculation', 'strategy', 'endgame', 'opening'] as const;
export type Area = (typeof areas)[number];

/** What a puzzle was given for. All results of one round carry the same id for it. */
export type Occasion =
  | { kind: 'free' }
  | { kind: 'test' | 'mixed'; round: string }
  | { kind: 'exercise'; round: string; exercise: string };

/** What there is to say about an attempt that is over. */
export type Outcome = Occasion & {
  /** The puzzle as it was at that time. Later it may be rated differently, or be gone. */
  puzzle: { id: string; rating: number; deviation: number; area: Area };
  solved: boolean;
  /** How long the player took, in milliseconds. */
  duration: number;
};

/**
 * What happened in one attempt at one puzzle. It never changes once it is recorded, so new fields
 * are optional: the results before them do not have them. Versions of the app that do not know a
 * field keep it.
 */
export type Result = Outcome & {
  /** Only goes up when older versions of the app would get something wrong, as with a new kind. */
  version: 1;
  id: string;
  /** Where it was recorded: in this browser, or in the app on that Mac. */
  device: string;
  /** When the attempt was over, in milliseconds since 1970. */
  time: number;
};

/** Why something cannot be read: it is damaged, or a newer version of the app has written it. */
export type Flaw = 'broken' | 'newer';

/** What is wrong with something that should be a result. Nothing, if it is one. */
export function flawOf(value: unknown): Flaw | undefined {
  if (!isRecord(value)) return 'broken';
  return flawOfVersion(value.version) ?? (isComplete(value) ? undefined : 'broken');
}

export const isResult = (value: unknown): value is Result => flawOf(value) === undefined;

/** Versions are counted from 1, and this one is the first. */
export function flawOfVersion(version: unknown): Flaw | undefined {
  if (!isNumber(version) || !Number.isInteger(version) || version < 1) return 'broken';
  return version > 1 ? 'newer' : undefined;
}

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null;
}

function isComplete({ id, device, time, puzzle, solved, duration, ...occasion }: Fields): boolean {
  return (
    isText(id) &&
    isText(device) &&
    isNumber(time) &&
    isOccasion(occasion) &&
    isRecord(puzzle) &&
    isText(puzzle.id) &&
    isNumber(puzzle.rating) &&
    isNumber(puzzle.deviation) &&
    areas.some((area) => area === puzzle.area) &&
    typeof solved === 'boolean' &&
    isNumber(duration) &&
    duration >= 0
  );
}

function isOccasion({ kind, round, exercise }: Fields): boolean {
  if (kind === 'free') return true;
  if (kind === 'test' || kind === 'mixed') return isText(round);
  return kind === 'exercise' && isText(round) && isText(exercise);
}

type Fields = Partial<Record<string, unknown>>;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isNumber = (value: unknown): value is number => Number.isFinite(value);
