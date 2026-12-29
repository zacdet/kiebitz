import { inOrder } from '../progress/order';
import { shortId, type Beginning, type End, type Entry, type RecordedEntry } from './entry';
import { strengths } from './strength';

/** What there is to say about a game without looking at its moves. */
export interface Summary {
  id: string;
  /** When it began, in milliseconds since 1970. */
  time: number;
  beginning: Beginning;
  /** How it has ended. Nothing, if it still goes on. */
  end: End | undefined;
  /** When it ended, or when it began if it still goes on. */
  latest: number;
  /** What has helped the player first, if anything has. */
  help: Help | undefined;
}

/** What a player can do here, but not in a game against somebody else. */
export type Help =
  /** They have taken back a move. */
  | 'takenBack'
  /** They have looked at the best move after a halt. */
  | 'solution'
  /** They have played something else after a halt. Without `haltKinds`, it is `takenBack`. */
  | 'replaced';

/** The kinds of entries that a summary comes from. There are few of them, unlike the moves. */
export const summaryKinds = [
  'beginning',
  'takenBack',
  'end',
  'solution',
] as const satisfies Entry['kind'][];

/** With these as well, it says when a move was taken back because of a halt. */
export const haltKinds = ['halt', 'hint'] as const satisfies Entry['kind'][];

/**
 * Whether the player can still go on with a game. A newer version of the app may have more opponents
 * than this one.
 */
export const isUnfinished = ({ beginning, end }: Summary): boolean =>
  !end && beginning.opponent.number <= strengths.length;

/** A summary of every game whose beginning is among these entries, the latest game first. */
export function summarize(entries: readonly RecordedEntry[]): Summary[] {
  const games = new Map<string, Summary>();
  /** The halts, and the hints that the player has asked for there. */
  const halts = new Set<string>();
  // The beginning comes before all that has happened since.
  for (const entry of entries.toSorted(inOrder)) {
    const { game: id, time } = entry;
    const game = games.get(id);
    if (game) {
      const end = endAfter(game.end, entry);
      if (end !== game.end) game.latest = end ? time : game.time;
      game.end = end;
      if (entry.kind === 'halt' || entry.kind === 'hint') halts.add(shortId(entry.id));
      if (entry.kind === 'solution') game.help ??= 'solution';
      // Whoever stays with their move leaves another entry in between.
      if (entry.kind === 'takenBack')
        game.help ??= halts.has(entry.after) ? 'replaced' : 'takenBack';
    } else if (entry.kind === 'beginning') {
      games.set(id, { id, time, beginning: entry, end: undefined, latest: time, help: undefined });
    }
  }
  return [...games.values()].reverse();
}

/** This list of all games once there is something new in one of them, from all entries of that one. */
export function updated(
  games: readonly Summary[],
  entries: readonly RecordedEntry[],
): readonly Summary[] {
  const [game] = summarize(entries);
  if (!game) return games;
  const others = games.filter(({ id }) => id !== game.id);
  return [game, ...others].sort((a, b) => b.time - a.time);
}

/**
 * How a game has ended once there is one more entry, as far as that does not depend on the board.
 * The first end is the one that counts. But a game that was abandoned may still go on in another
 * window, and then it ends like any other.
 */
export function endAfter(end: End | undefined, entry: Entry): End | undefined {
  if (entry.kind === 'takenBack') return undefined;
  return entry.kind === 'end' && (!end || end.by === 'abandoned') ? entry : end;
}

/** What has come of a game for the player. */
export type Outcome = 'won' | 'drawn' | 'lost' | 'abandoned';

/** As long as the game goes on, nothing has come of it. */
export function outcomeOf({ beginning, end }: Summary): Outcome | undefined {
  if (end?.winner) return end.winner === beginning.player ? 'won' : 'lost';
  if (end?.by === 'abandoned') return 'abandoned';
  return end && 'drawn';
}
