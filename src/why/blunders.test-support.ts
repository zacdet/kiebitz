// For tests: blunders in games at Lichess, and what the engine finds before and after them.
import type { Line } from '../board/line';
import { NODES, type Engine } from '../engine/engine';
import de from '../i18n/de/why';
import { readFinding, type WrittenFinding } from './cases.test-support';
import { askInGame } from './game';
import { play } from './play.test-support';
import { sentence } from './sentence';

/** A blunder in a game at Lichess. */
export interface Example {
  fen: string;
  /** What the opponent has just played. */
  last: string;
  move: string;
  /** What the engine finds before and after it, first at a million positions, then at two. */
  looks: { before: WrittenFinding; after?: WrittenFinding }[];
}

export const lineOf = ({ fen, last, move }: Example) => play(fen, `${last} ${move}`);

/** An engine that finds just this, and that remembers at how many positions it had to look. */
export function engineFor({ looks }: Pick<Example, 'looks'>, move: Line) {
  const searches: number[] = [];
  const search: Engine['search'] = ({ turn }, nodes) => {
    searches.push(nodes);
    const look = looks[nodes === NODES ? 0 : 1];
    const found = turn === move.position.turn ? look?.after : look?.before;
    return Promise.resolve(found && readFinding(found));
  };
  return { searches, engine: { search } satisfies Engine };
}

export function why(example: Example, line = lineOf(example), hasStopped = false) {
  return askInGame(line, engineFor(example, line).engine, { hasStopped });
}

/** What the move loses, and what the player has missed. */
export async function says(...blunder: Parameters<typeof why>) {
  const { lost, missed } = (await why(...blunder))!;
  return { lost: lost && sentence(lost, de), missed: missed && sentence(missed, de) };
}

/** The example, but something else is found, be it only by the last look. */
export const butLast = (example: Example, found: Partial<Example['looks'][number]>): Example => ({
  ...example,
  looks: example.looks.map((look, i, { length }) =>
    i === length - 1 ? { ...look, ...found } : look,
  ),
});
