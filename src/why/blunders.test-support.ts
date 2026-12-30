// For tests: blunders in games at Lichess, and what the engine finds before and after them.
import { makeBoardFen } from 'chessops/fen';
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
  /** What it finds at a million positions if the opponent moves instead of the player. */
  unmoved?: WrittenFinding;
}

/**
 * RhKUfmxz#61: the bishop on f2 steps out of the way of the rook, which gives check, and then it takes
 * the other bishop on g5. The first look has it go to e3 for that, and the second one to h4.
 */
export const twoReplies: Example = {
  fen: 'r5k1/5p2/1np3p1/pp2p3/4P1B1/PPP4R/3r1bK1/2B4R b - - 3 30',
  last: 'd2c2',
  move: 'c1g5',
  looks: [
    {
      before: { cp: -35, moves: 'h3h8 g8g7 h8h7 g7f6 h1f1 c2c1 f1c1 f2e3 c1d1 f6e7 d1d3 e3c1' },
      after: { cp: 646, moves: 'f2e3 g2g3 e3g5 h3h8 g8g7 h8h7 g7f6 h1f1 g5f4 f1f4 e5f4 g3f4' },
    },
    {
      before: { cp: -26, moves: 'h3h8 g8g7 h8h7 g7f6 h1f1 c2c1 f1c1 f2e3 c1d1 f6e7 a3a4 b5a4' },
      after: { cp: 699, moves: 'f2h4 g2g1 h4g5 h3h8 g8g7 h1h7 g7f6 h8a8 b6a8 g4d7 a8c7 h7h3' },
    },
  ],
};

export const lineOf = ({ fen, last, move }: Example) => play(fen, `${last} ${move}`);

/** An engine that finds just this, and that remembers at how many positions it had to look. */
export function engineFor({ looks, unmoved }: Pick<Example, 'looks' | 'unmoved'>, move: Line) {
  const searches: number[] = [];
  const search: Engine['search'] = ({ board, turn }, nodes) => {
    searches.push(nodes);
    const look = looks[nodes === NODES ? 0 : 1];
    const isUnmoved =
      turn === move.position.turn &&
      makeBoardFen(board) === makeBoardFen(move.back().position.board);
    const after = isUnmoved ? unmoved : look?.after;
    const found = turn === move.position.turn ? after : look?.before;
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

/** A blunder where the engine finds the same at a million positions and at two. */
export interface Settled extends Pick<Example, 'fen' | 'last' | 'move'> {
  before: WrittenFinding;
  after: WrittenFinding;
}

/** What the app says next to the reply. */
export const saysAtReply = async ({ before, after, ...blunder }: Settled) =>
  (await says({ ...blunder, looks: [1, 2].map(() => ({ before, after })) })).lost;

/** The example, but something else is found, be it only by the last look. */
export const butLast = (example: Example, found: Partial<Example['looks'][number]>): Example => ({
  ...example,
  looks: example.looks.map((look, i, { length }) =>
    i === length - 1 ? { ...look, ...found } : look,
  ),
});
