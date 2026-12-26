import type { Chess } from 'chessops/chess';
import type { Color, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { balance, ENOUGH, exchange, exchangeFrom, kept, value } from './material';
import { choices, reach, type Step } from './steps';

/** An attack on some pieces, of which one has to fall. */
interface Attack {
  targets: Square[];
  /** The pieces that attack. */
  by: Square[];
}

export interface Outcome {
  /**
   * Which targets can fall, by where they stood. More than one if the other side can still choose,
   * none if another piece takes the attacker instead, or still can, at a higher price.
   */
  falls: Square[];
  /** What the piece that falls is worth at least, in pawns. */
  value: number;
  /** How many moves are on the board when it has fallen, unless the line ends before. */
  paysOff?: number;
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
  // Only a capture can win a target, so there is no need to try the other moves.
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
  which: 'all' | 'captures',
  judge: (moves: Step[]) => Outcome | undefined,
): Outcome | undefined {
  const outcomes: Outcome[] = [];
  for (const answer of position.turn === side ? [undefined] : choices(position)) {
    const moves = choices(answer?.after ?? position, which);
    let results = moves.map((move) => judge(answer ? [answer, move] : [move]));
    // Giving up a piece may only put things off.
    if (answer && results.every((result) => !result))
      results = moves
        .filter(({ taken }) => taken === answer.to)
        .map((move) => forced(move.after, side, which, (later) => judge([answer, move, ...later])));
    const [best] = results
      .filter((result) => result !== undefined)
      .sort((a, b) => b.value - a.value);
    if (!best) return undefined;
    outcomes.push(best);
  }
  if (!outcomes.length) return undefined;
  const all = outcomes.map(({ falls }) => falls);
  return {
    falls: all.every((falls) => falls.length) ? [...new Set(all.flat())] : [],
    value: Math.min(...outcomes.map(({ value }) => value)),
  };
}

/** A piece that is attacked, or one that has taken an attacker. */
interface Target {
  /** Where it stood when the attack began. */
  from?: Square;
  /** Where it is now. */
  at: Square;
  /** What it has taken since, in pawns. That counts against what falls. */
  took: number;
  /** Whether it has just taken something or given check, which may only put things off. */
  delays: boolean;
}

/** Whether the attack wins something in these moves, or is over, or still open at the end. */
function follow(key: Step, moves: Step[], attack: Attack): Outcome | 'over' | 'open' {
  const { side } = key;
  /** The attackers that still stand where they did. */
  let by = attack.by;
  /** The targets that have not got away. */
  let targets: Target[] = attack.targets.map((from) => ({
    from,
    at: from,
    took: 0,
    delays: false,
  }));
  /** Without an attacker, only what the others attack is still a target. */
  const drop = (attacker: Square, { after }: Step) => {
    by = by.filter((square) => square !== attacker);
    targets = targets.filter(({ at }) => by.some((square) => reach(after, square).has(at)));
  };

  for (const move of moves) {
    const { from, to, taken, before, after, promotion } = move;
    if (move.side === side) {
      const target = targets.find(({ at }) => at === taken);
      if (target && (target.delays || takesPart(move, by))) {
        const wins = won(move, moves.at(-1)!, balance(key.before, side), target.took);
        // If a pawn becomes a queen with it, that is what wins most.
        if (wins >= ENOUGH && !promotion)
          return {
            falls: target.from === undefined ? [] : [target.from],
            value: value(before, target.at),
            paysOff: move.ply,
          };
      }
      targets = targets.filter((other) => other !== target);
      if (by.includes(from)) drop(from, move);
    } else {
      const target = targets.find(({ at }) => at === from);
      const attacker = by.find((square) => square === taken);
      targets = targets.filter((other) => other !== target);
      if (attacker !== undefined) drop(attacker, move);
      if (target || attacker !== undefined) {
        const took = balance(before, side) - balance(after, side) + (target?.took ?? 0);
        const delays = taken !== undefined || after.isCheck();
        targets.push({ from: target?.from, at: to, took, delays });
      }
      // If nothing can be taken now, then what falls later falls for another reason, unless it is a
      // check that puts it off. Only a piece that is pinned stays where it is, so there is time to
      // attack it once more.
      const holds = ({ at }: Target) =>
        exchange(after, at) >= ENOUGH || by.some((square) => pins(after, square, at));
      if (!after.isCheck() && !targets.some(holds)) return 'over';
    }
    if (!targets.length) return 'over';
  }
  return 'open';
}

/** Whether a piece would give check if another one were not in its way. */
function pins(position: Chess, by: Square, front: Square): boolean {
  const { board } = position;
  const king = board.kingOf(opposite(board.getColor(by)!))!;
  return reach(position, by, board.occupied.without(front)).has(king);
}

/** Whether one of the attackers takes, or at least covers the piece that does. */
function takesPart({ to, before }: Step, by: Square[]): boolean {
  return by.some((square) => reach(before, square).has(to));
}

/**
 * How much a side wins with a move that takes something: right away, less what the piece it takes
 * has taken before, and still at the end of the line, compared with an earlier balance. Whatever
 * the other side takes in return counts there.
 */
export function won(
  { side, to, before, after }: Step,
  last: Step,
  earlier: number,
  took = 0,
): number {
  return Math.min(
    kept(after, side, to) - balance(before, side) - took,
    kept(last.after, side, last.to) - earlier,
  );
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
