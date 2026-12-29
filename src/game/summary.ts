import { inOrder } from '../progress/order';
import type { Beginning, End, Entry, RecordedEntry } from './entry';

/** What there is to say about a game without looking at its moves. */
export interface Summary {
  id: string;
  /** When it began, in milliseconds since 1970. */
  time: number;
  beginning: Beginning;
  /** How it has ended. Nothing, if it still goes on. */
  end: End | undefined;
}

/** The kinds of entries that a summary comes from. There are few of them, unlike the moves. */
export const summaryKinds = ['beginning', 'takenBack', 'end'] as const;

/** A summary of every game whose beginning is among these entries, the latest game first. */
export function summarize(entries: readonly RecordedEntry[]): Summary[] {
  const games = new Map<string, Summary>();
  // The beginning comes before all that has happened since.
  for (const entry of entries.toSorted(inOrder)) {
    const { game: id, time } = entry;
    const game = games.get(id);
    if (game) game.end = endAfter(game.end, entry);
    else if (entry.kind === 'beginning') {
      games.set(id, { id, time, beginning: entry, end: undefined });
    }
  }
  return [...games.values()].reverse();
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
