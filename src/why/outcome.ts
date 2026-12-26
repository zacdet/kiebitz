import type { Chess } from 'chessops/chess';
import type { SquareSet } from 'chessops/squareSet';
import type { Color, Square } from 'chessops/types';
import { balance, ENOUGH, exchange, exchangeFrom, kept, value } from './material';
import { choices, reach, type Step } from './steps';

/** An attack on some pieces, of which one has to fall. */
interface Attack {
  targets: Square[];
  /** The pieces that attack. */
  by: Square[];
  /** Where a target may go without escaping, such as a pinned piece on its line. */
  within?: SquareSet;
}

export interface Outcome {
  /**
   * Which targets can fall, by where they stood. More than one if the other side can still choose,
   * none if it takes the attacker instead, at a higher price.
   */
  falls: Square[];
  /** What the piece that falls is worth at least, in pawns. */
  value: number;
}

/**
 * What becomes of an attack that a move begins. Nothing, unless it wins one of the targets, or
 * whatever takes the attacker: in the moves that follow or, where the line ends before, no matter
 * what the other side answers.
 */
export function outcome(key: Step & { rest: Step[] }, attack: Attack): Outcome | undefined {
  const { side, before, after, rest } = key;
  // What could be taken before does not fall because of this move.
  const targets = attack.targets.filter((target) => exchange(before, target) < ENOUGH);
  const aim = { ...attack, targets };
  const played = follow(key, rest, aim);
  if (played !== 'open') return played === 'over' ? undefined : played;

  const last = rest.at(-1) ?? key;
  // If the line has won something else by now, this is not what it was about.
  if (kept(last.after, side, last.to) - balance(after, side) >= ENOUGH) return undefined;
  return forced(last.after, side, 'captures', (moves) => {
    const result = follow(key, [...rest, ...moves], aim);
    return typeof result === 'object' ? result : undefined;
  });
}

/**
 * What a side gets with its next move, whatever the other side answers. Nothing, if there is an
 * answer that saves everything.
 */
export function forced(
  position: Chess,
  side: Color,
  only: 'all' | 'captures',
  judge: (moves: Step[]) => Outcome | undefined,
): Outcome | undefined {
  const outcomes: Outcome[] = [];
  for (const answer of position.turn === side ? [undefined] : choices(position)) {
    const moves = choices(answer?.after ?? position, only);
    let results = moves.map((move) => judge(answer ? [answer, move] : [move]));
    // Giving up a piece may only put things off.
    if (answer && results.every((result) => !result))
      results = moves
        .filter(({ taken }) => taken === answer.to)
        .map((move) => forced(move.after, side, only, (later) => judge([answer, move, ...later])));
    const [best] = results
      .filter((result) => result !== undefined)
      .sort((a, b) => b.value - a.value);
    if (!best) return undefined;
    outcomes.push(best);
  }
  if (!outcomes.length) return undefined;
  return {
    falls: [...new Set(outcomes.flatMap(({ falls }) => falls))],
    value: Math.min(...outcomes.map(({ value }) => value)),
  };
}

/** Whether the attack wins something in these moves, or is over, or still open at the end. */
function follow(key: Step, moves: Step[], attack: Attack): Outcome | 'over' | 'open' {
  const { side } = key;
  /** The attackers that still stand where they did. */
  let by = attack.by;
  /** Where the targets are now, by where they stood. */
  const now = new Map(attack.targets.map((target) => [target, target]));
  const targetOn = (square?: Square) => [...now].find(([, at]) => at === square)?.[0];
  /** Without an attacker, only what the others attack is still a target. */
  const drop = (attacker: Square, { after }: Step) => {
    by = by.filter((square) => square !== attacker);
    for (const [target, at] of now)
      if (!by.some((square) => reach(after, square).has(at))) now.delete(target);
  };
  /**
   * The answer before, if it may only put things off: a target takes something or gives check, or
   * something takes an attacker. Taking what has moved there wins it all the same.
   */
  let delay: { target?: Square; at: Square; balance: number } | undefined;

  for (const move of moves) {
    const { from, to, taken, before, after, promotion } = move;
    if (move.side === side) {
      const delayed = delay?.at === taken ? delay : undefined;
      const target = delayed ? delayed.target : targetOn(taken);
      if (delayed || (target !== undefined && takesPart(move, by))) {
        const wins = won(move, moves.at(-1)!, balance(key.before, side), delayed?.balance);
        // If a pawn becomes a queen with it, that is what wins most.
        if (wins >= ENOUGH && !promotion)
          return { falls: target === undefined ? [] : [target], value: value(before, taken!) };
      }
      if (target !== undefined) now.delete(target);
      if (by.includes(from)) drop(from, move);
      delay = undefined;
    } else {
      const target = targetOn(from);
      const attacker = by.find((square) => square === taken);
      if (target !== undefined) now.delete(target);
      if (attacker !== undefined) drop(attacker, move);
      if (
        attacker !== undefined ||
        (target !== undefined && (taken !== undefined || after.isCheck()))
      )
        delay = { target, at: to, balance: balance(before, side) };
      else if (target !== undefined && attack.within?.has(to)) now.set(target, to);
    }
    if (!now.size && !delay) return 'over';
  }
  return 'open';
}

/** Whether one of the attackers takes, or at least covers the piece that does. */
function takesPart({ from, to, before }: Step, by: Square[]): boolean {
  return by.includes(from) || by.some((square) => reach(before, square).has(to));
}

/**
 * How much a side wins with a move that takes something, compared with the balance before it. If
 * less than that remains of an earlier balance, because the other side has taken something in the
 * meantime and the line does not take it back, only what remains counts.
 */
export function won(
  { side, to, before, after }: Step,
  last: Step,
  earlier: number,
  shortly = balance(before, side),
): number {
  const now = kept(after, side, to);
  return Math.min(now - shortly, Math.max(now, kept(last.after, side, last.to)) - earlier);
}

/** Whether a piece gives check, or would win enough by taking the other if it were its turn. */
export function threatens(position: Chess, from: Square, target: Square): boolean {
  if (position.board.king.has(target)) return true;
  const free = position.clone();
  // Whoever else gives check would keep the other side from taking back, but not for long.
  for (const checker of position.ctx().checkers) if (checker !== from) free.board.take(checker);
  free.turn = position.board.white.has(from) ? 'white' : 'black';
  return free.dests(from).has(target) && exchangeFrom(free, from, target) >= ENOUGH;
}
