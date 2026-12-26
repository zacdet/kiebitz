import { between, pawnAttacks } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import { ROLES, type Color, type Role, type Square } from 'chessops/types';
import { opposite, squareFile, squareFromCoords } from 'chessops/util';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import { balance, ENOUGH, exchange, kept, value } from './material';
import { forced, outcome, threatens, won } from './outcome';
import { play, reach, steps, type Step } from './steps';

/** The kinds of motifs, from the one that explains most to the one that explains least. */
export const kinds = [
  'mate',
  'passedPawn',
  'discoveredAttack',
  'skewer',
  'pin',
  'fork',
  'hangingPiece',
] as const;

export type Kind = (typeof kinds)[number];

/** What there is to say about a motif. Some kinds work in more than one way. */
export type Sentence =
  | 'givesMate'
  | 'giveMate'
  | 'getsThrough'
  | 'clearsTheWay'
  | 'nobodyCanTakeBack'
  | 'gainsTime'
  | 'hasToMove'
  | 'cannotTakeBack'
  | 'cannotLeave'
  | 'attacksBoth'
  | 'attacksTwo'
  | 'hasNoCover'
  | 'isWorthMore'
  | 'hasTooLittleCover';

export interface Motif {
  kind: Kind;
  /** How many moves of the line are on the board when it can be seen. */
  ply: number;
  /**
   * Arrows for attacks or for the way of a pawn, and a circle around what falls or what the sentence
   * is about.
   */
  marks: Mark[];
  /**
   * Where the piece stands that falls, or stood if it has just fallen. Not there for a mate, for a
   * pawn that gets through, or if it is still open which piece falls.
   */
  falls?: Square;
  says: Sentence;
  /** The pieces for the gaps in the sentence, in this order. Others that take part may follow. */
  pieces: Role[];
  /**
   * What the piece that falls is worth, in pawns, or how much a pawn gains by its promotion. It is
   * there to compare motifs, the app does not show it.
   */
  value: number;
  /**
   * How many moves of the line are on the board when it has paid off: a piece has fallen, the pawn
   * has become a queen, or it is mate. Not there if the line ends before.
   */
  paysOff?: number;
}

/** The motifs that work for a side in the rest of a line, each proven on the board. */
export function motifs(line: Line, side: Color): Motif[] {
  const all = steps(line);
  const first = all.findIndex((step) => step.side === side);
  const found = all.flatMap((move, i) => {
    if (move.side !== side) return [];
    const key: Key = {
      ...move,
      ply: line.ply + i + 1,
      earlier: i > 0 ? all[i - 1]!.before : line.back().position,
      rest: all.slice(i + 1),
      opens: i === first,
      previous: all.slice(0, i).findLast((step) => step.side === side && step.to === move.from),
    };
    // All rules but one look at the square a move goes to. In castling no piece ends up there.
    return kinds
      .filter((kind) => kind === 'mate' || !move.castles)
      .flatMap((kind) => rules[kind](key).map((proof) => ({ kind, ply: key.ply, ...proof })));
  });
  // A motif that lasts for several moves is shown where it begins.
  const shows = ({ kind, marks }: Motif) => JSON.stringify([kind, marks]);
  return found.filter((motif, i) => found.findIndex((o) => shows(o) === shows(motif)) === i);
}

/** The move that a motif begins with. */
interface Key extends Step {
  ply: number;
  /** The position before the opponent's last move. */
  earlier: Chess;
  /** The moves after it. */
  rest: Step[];
  /** Whether it is the first move of its side in the line. */
  opens: boolean;
  /** The move before with the same piece, if there is one in the line. */
  previous?: Step;
}

/** What a rule finds. It can be seen after the move, unless the rule says otherwise. */
type Proof = Omit<Motif, 'kind' | 'ply'> & { ply?: number };

type Rule = (key: Key) => Proof[];

const arrow = (from: Square, to: Square): Mark => ({ kind: 'arrow', from, to });
const circle = (square: Square): Mark => ({ kind: 'circle', square });

const mate: Rule = ({ after, side, ply }) => {
  if (!after.isCheckmate()) return [];
  const king = after.board.kingOf(opposite(side))!;
  const checkers = byImportance(after, after.ctx().checkers);
  return [
    {
      marks: [...checkers.map((from) => arrow(from, king)), circle(king)],
      says: checkers.length > 1 ? 'giveMate' : 'givesMate',
      pieces: roles(after, checkers),
      value: Infinity,
      paysOff: ply,
    },
  ];
};

/** The first move takes a piece that has too little cover. */
const hangingPiece: Rule = (key) => {
  const { side, from, to, taken, opens, before, after, earlier, rest, ply } = key;
  if (!opens || taken === undefined) return [];
  // What counts is what is left at the end of the line. But taking back what the opponent has just
  // taken is no gain, whatever follows.
  const wins = (last: Step) => won(key, last, balance(earlier, side)) >= ENOUGH;
  const hasJustMoved = !earlier.board[opposite(side)].has(taken);
  if (!wins(rest.at(-1) ?? key) || (hasJustMoved && !wins(key))) return [];

  const isWorthMore = value(before, taken) - value(before, from) >= ENOUGH;
  const cover = after.kingAttackers(to, opposite(side), after.board.occupied);
  const says = cover.isEmpty() ? 'hasNoCover' : isWorthMore ? 'isWorthMore' : 'hasTooLittleCover';
  return [
    {
      ply: ply - 1,
      marks: [arrow(from, to), circle(taken)],
      falls: taken,
      says,
      pieces: roles(before, [taken, from]),
      value: value(before, taken),
      paysOff: ply,
    },
  ];
};

/**
 * A pawn runs through and becomes a queen that stays, or that costs the other side a piece. If the
 * line ends one step before, nothing may stop it any more.
 */
const passedPawn: Rule = (key) => {
  const { side, before, after, rest, previous, ply } = key;
  if (!before.board.pawn.has(key.from)) return [];
  // It is shown from where the pawn runs straight on and nothing is in its way.
  const runs = (step: Step) => isStraight(step) && hasFreeWay(step.before, side, step.from);
  if (isStraight(key)) {
    if (!runs(key) || (previous && runs(previous))) return [];
  } else if (!key.promotion && !hasFreeWay(after, side, key.to)) return [];
  let last: Step = key;
  for (const step of rest) {
    if (last.promotion) break;
    if (step.from === last.to) {
      if (!isStraight(key) || !isStraight(step)) return [];
      last = step;
    } else if (step.to === last.to) return [];
  }
  const goal = lastSquare(side, last.to);
  const pays = ({ to, before, after }: Step) => kept(after, side, to) - balance(before, side);
  const result = last.promotion
    ? { value: pays(last), paysOff: last.ply }
    : forced((rest.at(-1) ?? key).after, side, 'all', (moves) => {
        const step = moves.at(-1)!;
        const wins = step.from === last.to && step.to === goal ? pays(step) : 0;
        return wins < ENOUGH ? undefined : { falls: [], value: wins };
      });
  if (!result || result.value < ENOUGH) return [];
  // A pawn that has to take something first runs from there.
  const from = isStraight(key) || last.promotion ? key.from : key.to;
  return [
    {
      ply: from === key.from ? ply - 1 : ply,
      marks: [arrow(from, goal), circle(goal)],
      says: 'getsThrough',
      pieces: [],
      value: result.value,
      paysOff: result.paysOff,
    },
  ];
};

const isStraight = ({ from, to }: Step) => squareFile(from) === squareFile(to);

/** Where a pawn becomes a queen if it runs straight on. */
const lastSquare = (side: Color, from: Square): Square =>
  squareFromCoords(squareFile(from), side === 'white' ? 7 : 0)!;

/** Whether nothing stands between a pawn and a new queen, and no other pawn can take it there. */
function hasFreeWay({ board }: Chess, side: Color, from: Square): boolean {
  const last = lastSquare(side, from);
  const others = board.pieces(opposite(side), 'pawn');
  return [...between(from, last).with(last)].every(
    (square) => !board.occupied.has(square) && pawnAttacks(side, square).isDisjoint(others),
  );
}

/** The piece that has just moved attacks two others at once, and wins one or what takes it. */
const fork: Rule = (key) => {
  const { side, to, after } = key;
  const targets = byImportance(
    after,
    reach(after, to).intersect(after.board[opposite(side)]),
  ).filter((target) => threatens(after, to, target));
  if (targets.length < 2) return [];
  const result = outcome(key, { by: [to], targets });
  if (!result) return [];
  // Of more than two it shows the one that falls, and otherwise the most important ones.
  const falls = only(result.falls);
  const others = targets.filter((target) => target !== falls);
  const shown = falls === undefined ? others.slice(0, 2) : byImportance(after, [falls, others[0]!]);
  const pieces = roles(after, [to, ...shown]);
  return [
    {
      marks: [
        ...shown.map((target) => arrow(to, target)),
        ...(falls === undefined ? [] : [circle(falls)]),
      ],
      falls,
      says: pieces[1] === pieces[2] ? 'attacksTwo' : 'attacksBoth',
      pieces,
      value: result.value,
      paysOff: result.paysOff,
    },
  ];
};

/** A piece steps out of the way of another one, which then wins something or gives check. */
const discoveredAttack: Rule = (key) => {
  const { side, from, to, taken, before, after, ply } = key;
  const opponents = after.board[opposite(side)];
  return [...after.board[side].without(to)].flatMap((by): Proof[] => {
    const target = reach(after, by).diff(reach(before, by)).intersect(opponents).first();
    if (target === undefined) return [];
    if (!after.board.king.has(target)) {
      const result = threatens(after, by, target) && outcome(key, { by: [by], targets: [target] });
      if (!result || !result.falls.includes(target)) return [];
      return [
        {
          marks: [arrow(by, target), circle(target)],
          falls: target,
          says: 'clearsTheWay',
          pieces: roles(before, [from, by, target]),
          value: result.value,
          paysOff: result.paysOff,
        },
      ];
    }
    const found: Proof[] = [];
    // The check keeps the other side from taking back.
    if (taken !== undefined) {
      const free = after.clone();
      free.board.take(by);
      if (paysOnlyWithoutReply(key, balance(after, side) - exchange(free, to)))
        found.push({
          marks: [arrow(by, target), circle(to)],
          falls: taken,
          says: 'nobodyCanTakeBack',
          pieces: roles(before, [by]),
          value: value(before, taken),
          paysOff: ply,
        });
    }
    // The check gives the piece in front the time to take something.
    const result = outcome(key, {
      by: [by, to],
      targets: [...reach(after, to).intersect(opponents)],
    });
    const falls = result && only(result.falls);
    if (result && falls !== undefined)
      found.push({
        marks: [arrow(by, target), arrow(to, falls), circle(falls)],
        falls,
        says: 'gainsTime',
        pieces: roles(before, [by, falls]),
        value: result.value,
        paysOff: result.paysOff,
      });
    return found;
  });
};

/** A piece has to leave a line, and the one behind it falls. */
const skewer: Rule = (key) => {
  const { side, to, before, after } = key;
  const opponents = after.board[opposite(side)];
  return lines(after, side).flatMap(({ by, front, behind }): Proof[] => {
    if (behind === undefined || !opponents.has(front) || !opponents.has(behind)) return [];
    if (by !== to && reach(before, by).has(front)) return [];
    if (importance(after, front) < importance(after, behind)) return [];
    if (!threatens(after, by, front)) return [];
    const result = outcome(key, { by: [by], targets: [front, behind] });
    if (!result?.falls.includes(behind)) return [];
    return [
      {
        marks: [arrow(by, behind), circle(behind)],
        falls: behind,
        says: 'hasToMove',
        pieces: roles(after, [front, behind]),
        value: result.value,
        paysOff: result.paysOff,
      },
    ];
  });
};

/** A piece cannot leave a line because its king stands behind it. */
const pin: Rule = (key) => {
  const { side, to, taken, before, after, ply } = key;
  const king = after.board.kingOf(opposite(side))!;
  return lines(after, side).flatMap(({ by, front, behind }): Proof[] => {
    if (behind !== king || !after.board[opposite(side)].has(front)) return [];
    const marks = [arrow(by, king), circle(front)];
    const pieces = roles(after, [front]);
    const found: Proof[] = [];
    if (taken !== undefined && reach(after, front).has(to)) {
      const { after: reply } = play(after, front, to);
      if (paysOnlyWithoutReply(key, balance(reply, side) + exchange(reply, to)))
        found.push({
          marks,
          falls: taken,
          says: 'cannotTakeBack',
          pieces,
          value: value(before, taken),
          paysOff: ply,
        });
    }
    if (presses(key, front)) {
      const result = outcome(key, { by: [by], targets: [front] });
      if (result?.falls.includes(front))
        found.push({
          marks,
          falls: front,
          says: 'cannotLeave',
          pieces,
          value: result.value,
          paysOff: result.paysOff,
        });
    }
    return found;
  });
};

const rules: Record<Kind, Rule> = {
  mate,
  passedPawn,
  discoveredAttack,
  skewer,
  pin,
  fork,
  hangingPiece,
};

/** What bishops, rooks and queens of a side look at: the first piece, and the one behind it. */
function lines(position: Chess, side: Color): { by: Square; front: Square; behind?: Square }[] {
  const { board } = position;
  const sliders = board.bishop.union(board.rook).union(board.queen).intersect(board[side]);
  return [...sliders].flatMap((by) => {
    const seen = reach(position, by);
    return [...seen.intersect(board.occupied)].map((front) => ({
      by,
      front,
      behind: reach(position, by, board.occupied.without(front))
        .diff(seen)
        .intersect(board.occupied)
        .first(),
    }));
  });
}

/**
 * Whether taking something pays, but would not if the other side could take back in a way that the
 * position forbids. `left` is the balance after that.
 */
function paysOnlyWithoutReply({ side, to, before, after }: Step, left: number): boolean {
  const start = balance(before, side);
  return kept(after, side, to) - start >= ENOUGH && left - start < ENOUGH;
}

/** Whether a move brings one more attacker against a square, or takes away one that covers it. */
function presses({ side, before, after }: Step, square: Square): boolean {
  const eyes = (position: Chess, color: Color) =>
    position.kingAttackers(square, color, position.board.occupied);
  return (
    eyes(after, side).diff(eyes(before, side)).nonEmpty() ||
    eyes(before, opposite(side))
      .diff(eyes(after, opposite(side)))
      .nonEmpty()
  );
}

const only = <T>(list: T[]): T | undefined => (list.length === 1 ? list[0] : undefined);

const roles = ({ board }: Chess, squares: Square[]): Role[] =>
  squares.map((square) => board.getRole(square)!);

/** How important a piece is, compared with others. */
const importance = ({ board }: Chess, square: Square): number =>
  ROLES.indexOf(board.getRole(square)!);

/** The most important piece comes first. */
const byImportance = (position: Chess, squares: Iterable<Square>): Square[] =>
  [...squares].sort((a, b) => importance(position, b) - importance(position, a));
