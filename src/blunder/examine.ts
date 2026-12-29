import type { Line } from '../board/line';
import { NODES, type ComparingEngine, type Finding } from '../engine/engine';
import { endOnBoard } from '../game/end';
import type { Look } from '../why/game';
import { check, type Checked } from './check';

/** How many positions the engine looks at for every move. */
export const GLANCE = 100_000;

/** From so many points on, a move is worth a long look, at `NODES` positions. */
export const SUSPICIOUS = 8;

/** What the engine has found in the position on the board, if it has looked at that many already. */
export type Known = (line: Line, nodes: number) => Finding | undefined;

/**
 * What is known about a position after the longest look that decides anything. For the reason of a
 * blunder, the engine takes one that is even longer. If that one counted as well, the counters of a
 * game would change once more after everything seemed to be there.
 */
export const longestOf =
  (known: Known) =>
  (line: Line): Finding | undefined =>
    known(line, NODES) ?? known(line, GLANCE);

/** What is clear about a move, with the look that has decided it. */
export interface Examined {
  checked: Checked;
  look: Look;
  nodes: number;
}

/** The search that has to come next. */
export interface Question {
  ask: Line;
  nodes: number;
}

/**
 * Whether the last move of a line is a blunder for a player of this strength, or what the engine
 * still has to look at to tell. A short look only rules out what is far from being one. For
 * everything else, and so for every blunder, a long look decides alone.
 */
export function examine(move: Line, strength: number, known: Known): Examined | Question {
  const long = lookAt(move, NODES, known);
  if (!('ask' in long)) return { checked: check(move, long, strength), look: long, nodes: NODES };
  const short = lookAt(move, GLANCE, known);
  if ('ask' in short) return short;
  const checked = check(move, short, strength);
  return checked.isBlunder || checked.points >= SUSPICIOUS
    ? long
    : { checked, look: short, nodes: GLANCE };
}

function lookAt(move: Line, nodes: number, known: Known): Look | Question {
  const before = known(move.back(), nodes);
  if (!before) return { ask: move.back(), nodes };
  if (endOnBoard(move)) return { before };
  const after = known(move, nodes);
  return after ? { before, after } : { ask: move, nodes };
}

/**
 * Asks the engine until it is clear. It never is if the engine does not work. A game asks in the
 * same order, but keeps what it finds, and can stop. This is for the measurements and the checks.
 */
export const examineWith = (
  engine: Pick<ComparingEngine, 'bestMoves'>,
  move: Line,
  strength: number,
): Promise<Examined | undefined> =>
  answered(engine, (known) => examine(move, strength, known), nothing);

/**
 * The long look at the last move of a line, which decides whether it is good enough. The engine only
 * has to look at what is not known yet. If it does not work or the look is called off, there is none.
 */
export const longLook = (
  engine: Pick<ComparingEngine, 'bestMoves'>,
  move: Line,
  known: Known = nothing,
  signal?: AbortSignal,
): Promise<Look | undefined> =>
  answered(engine, (known) => lookAt(move, NODES, known), known, signal);

const nothing: Known = () => undefined;

/** Has the engine answer one question after the other, until there is none left. */
async function answered<T extends object>(
  engine: Pick<ComparingEngine, 'bestMoves'>,
  next: (known: Known) => T | Question,
  known: Known,
  signal?: AbortSignal,
): Promise<T | undefined> {
  const found = new Map<string, Finding>();
  const key = (line: Line, nodes: number) => `${line.ply} ${nodes}`;
  for (;;) {
    const answer = next((line, nodes) => found.get(key(line, nodes)) ?? known(line, nodes));
    if (!('ask' in answer)) return answer;
    const { ask, nodes } = answer;
    const [finding] = await engine.bestMoves(ask, 1, nodes, signal);
    if (!finding) return undefined;
    found.set(key(ask, nodes), finding);
  }
}
