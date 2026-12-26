import type { Chess } from 'chessops/chess';
import type { SquareSet } from 'chessops/squareSet';
import type { Color, Square } from 'chessops/types';
import { balance, enough, exchange, take, value } from './material';
import { choices, reach, type Step } from './steps';

/** An attack on some pieces, of which one has to fall. */
interface Attack {
  targets: Square[];
  /** The pieces that attack. Any, if left out. */
  by?: Square[];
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
 * What becomes of an attack that a move begins. Nothing, unless one of the targets falls and that
 * pays: in the moves that follow or, where the line ends before, whatever the other side answers.
 */
export function outcome(key: Step, rest: Step[], attack: Attack): Outcome | undefined {
  // What could be taken before does not fall because of this move.
  const targets = attack.targets.filter((target) => exchange(key.before, target) < enough);
  const aim = { ...attack, targets };
  const played = follow(key, rest, aim);
  if (played !== 'open') return played === 'over' ? undefined : played;

  const last = rest.at(-1) ?? key;
  // If the line has won something else by now, this is not what it was about.
  if (settled(last) - balance(key.after, key.side) >= enough) return undefined;
  return forced(last.after, key.side, 'captures', (moves) => {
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

/** Whether a target falls in these moves, or the attack is over, or still open at the end. */
function follow(key: Step, moves: Step[], attack: Attack): Outcome | 'over' | 'open' {
  const { side } = key;
  /** The attackers that still stand where they did. */
  let by = attack.by;
  /** Where the targets are now, by where they stood. */
  const now = new Map(attack.targets.map((target) => [target, target]));
  const targetAt = (square?: Square) => [...now].find(([, at]) => at === square)?.[0];
  const lose = (attacker: Square, { after }: Step) => {
    by = by?.filter((square) => square !== attacker);
    for (const [target, at] of now)
      if (by && !by.some((square) => reach(after, square).has(at))) now.delete(target);
  };
  /** A target that takes something or gives check before it falls, or what takes the attacker. */
  let greedy: { target?: Square; at: Square; before: number } | undefined;

  for (const move of moves) {
    if (move.side === side) {
      const target = targetAt(move.taken);
      const passing = greedy?.at === move.taken ? greedy : undefined;
      if (passing || (target !== undefined && takesPart(move, by))) {
        // What the other side takes in the meantime counts, unless it is taken back later on.
        const total = Math.max(settled(move), settled(moves.at(-1)!)) - balance(key.before, side);
        const before = passing?.before ?? balance(move.before, side);
        const wins = Math.min(settled(move) - before, total);
        const fallen = passing ? passing.target : target;
        if (wins >= enough && !move.promotion)
          return {
            falls: fallen === undefined ? [] : [fallen],
            value: value(move.before, move.taken!),
          };
      }
      if (target !== undefined) now.delete(target);
      if (by?.includes(move.from)) lose(move.from, move);
      greedy = undefined;
    } else {
      const { taken, to } = move;
      const target = targetAt(move.from);
      const defends = taken !== undefined && by?.includes(taken);
      if (target !== undefined) now.delete(target);
      if (defends) lose(taken, move);
      if (defends || (target !== undefined && (taken !== undefined || move.after.isCheck())))
        greedy = { target, at: to, before: balance(move.before, side) };
      else if (target !== undefined && attack.within?.has(to)) now.set(target, to);
    }
    if (!now.size && !greedy) return 'over';
  }
  return 'open';
}

/** Whether one of the attackers takes, or at least covers the piece that does. */
function takesPart({ from, to, before }: Step, by?: Square[]): boolean {
  return !by || by.includes(from) || by.some((square) => reach(before, square).has(to));
}

/** The balance after a move, once both sides have finished taking on its square. */
export function settled({ side, to, after }: Step): number {
  const rest = exchange(after, to);
  return balance(after, side) + (after.turn === side ? rest : -rest);
}

/** Whether a piece gives check, or would win enough by taking the other if it were its turn. */
export function threatens(position: Chess, from: Square, target: Square): boolean {
  if (position.board.king.has(target)) return true;
  const free = position.clone();
  // Whoever else gives check would keep the other side from taking back, but not for long.
  for (const checker of position.ctx().checkers) if (checker !== from) free.board.take(checker);
  free.turn = position.board.white.has(from) ? 'white' : 'black';
  free.epSquare = undefined;
  return free.dests(from).has(target) && take(free, from, target) >= enough;
}
