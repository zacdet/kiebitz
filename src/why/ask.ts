import type { Chess } from 'chessops/chess';
import type { Line } from '../board/line';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { aftermath, type Aftermath, type Cost } from './aftermath';
import { named } from './kinds';
import { lostBy, type Lost } from './lost';
import { agreed, holds, isProven, type Missed } from './reason';

/**
 * How long somebody waits for the reply or for the reason at most, in milliseconds. By then most
 * players will have given up on it.
 */
export const PATIENCE = 5000;

/** How many positions the engine looks at to find out whether a reason is certain. */
export const TWICE = 2 * NODES;

/** Whether the engine needed longer than that for `NODES`, the last time that anybody could tell. */
let tooSlow = false;

/**
 * Whether to wait for the reply or the reason at all. On slow devices, players would wait in vain
 * every time.
 */
export const isWorthTheWait = () => !tooSlow;

/** Has the engine look at a position while somebody waits for it, and takes the time. */
export async function timedSearch(
  engine: Engine,
  position: Chess,
  nodes: number,
  signal?: AbortSignal,
): Promise<Finding | undefined> {
  // A search that has to wait until the engine is loaded does not tell how long others take.
  const { hasToLoad } = engine;
  const asked = performance.now();
  const finding = await engine.search(position, nodes, signal);
  const time = ((performance.now() - asked) * NODES) / nodes;
  if (!hasToLoad && (time > PATIENCE || !signal?.aborted)) tooSlow = time > PATIENCE;
  return finding;
}

/** What the app wants to know about a wrong move, or about one that may be wrong. */
export interface Question {
  /** The game up to that move. */
  move: Line;
  /** The puzzle, with the moves that would have been right. */
  solution: Line;
  /** Why it was wrong, as far as the solution alone can tell. */
  reason?: Missed;
}

/** What the engine has said about it so far. */
export interface Answer extends Omit<Aftermath, 'cost'> {
  /** What the move costs. Open if only the start of the puzzle can tell. */
  cost?: Cost | 'draw';
  /** Whether the move is good enough. Only there if no solution can tell. */
  isGood?: boolean;
  /** Whether the reason is certain. Open as long as the engine has not looked twice. */
  isSure?: boolean;
  /** What the wrong move loses, if that is certain. */
  lost?: Lost | 'open';
  /** What the player has missed. Only there if it is certain, and if the solution cannot tell. */
  missed?: Missed;
}

/**
 * Asks the engine, and tells what it says as often as there is something new to know. If there is
 * nothing more to come, it tells that by saying nothing.
 */
export type Ask = (
  question: Question,
  signal: AbortSignal,
  tell: (known?: Answer) => void,
) => Promise<void>;

/**
 * Asks the engine what follows a wrong move, and tells it as soon as the board can show it. If only
 * the start of the puzzle can tell what the move costs, it tells it once more when that is known.
 * After that the engine looks at the wrong move again, at twice as many positions. Only what still
 * stands then is certain: the reason, and what the move loses. If the engine does not work, it tells
 * that there is nothing more to come.
 */
export async function askAbout(
  { move: wrong, solution, reason }: Question,
  engine: Engine,
  signal: AbortSignal,
  tell: (known?: Answer & Aftermath) => void,
): Promise<void> {
  const after = await timedSearch(engine, wrong.position, NODES, signal);
  if (signal.aborted) return;
  if (!after) return tell();
  const stands = reason && holds(reason, wrong, after);
  const isOpen = stands && !isProven(reason);
  const lostAfter = (found: Finding) => named('puzzles', lostBy(wrong, solution, found));
  const lost = lostAfter(after);
  const isLossOpen = lost && !isProven(lost);
  let known: Answer & Aftermath = {
    ...aftermath(wrong, after),
    isSure: isOpen ? undefined : stands,
    lost: isLossOpen ? 'open' : lost,
  };
  tell(known);
  if (!known.cost) {
    const start = await engine.search(wrong.first().position, NODES, signal);
    if (signal.aborted) return;
    if (!start) return tell();
    known = { ...known, ...aftermath(wrong, after, start) };
    tell(known);
  }
  if (!isOpen && !isLossOpen) return;
  const deeper = await engine.search(wrong.position, TWICE, signal);
  if (signal.aborted) return;
  tell({
    ...known,
    isSure: isOpen ? !!deeper && holds(reason, wrong, deeper) : stands,
    lost: isLossOpen ? deeper && agreed([lost, lostAfter(deeper)]) : lost,
  });
}
