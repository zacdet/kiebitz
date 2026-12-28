import type { Beginning, End, Entry, Envelope } from './entry';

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

/** An entry, as far as a summary needs it. */
type Kept = Entry & Pick<Envelope, 'game' | 'time'>;

/** A summary of every game whose beginning is among these entries, the latest game first. */
export function summarize(entries: readonly Kept[]): Summary[] {
  const games = new Map<string, Summary>();
  // The beginning comes before all that has happened since.
  for (const entry of entries.toSorted((a, b) => a.time - b.time)) {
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
