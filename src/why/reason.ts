import type { Chess } from 'chessops/chess';
import type { NormalMove, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Finding } from '../engine/engine';
import { LONGEST_MATE, lossesUntilQuiet } from './aftermath';
import { balance, ENOUGH, exchangeFrom, kept, value, worth } from './material';
import { best, circle, motifs, type Motif } from './motifs';
import { threatens } from './outcome';
import { choices, reach, steps } from './steps';

/** Why a move was wrong: what the better one would have brought. */
export interface Reason extends Pick<Motif, 'pieces'> {
  kind: 'mate' | 'takingBack' | 'winning';
  says:
    | 'mateAtOnce'
    | 'mateIn'
    | 'notTakenBack'
    | 'wasUncovered'
    | 'couldTake'
    | 'wasTooWeak'
    | 'wouldGetThrough'
    | 'wouldClearTheWay'
    | 'wouldHaveToMove'
    | 'couldNotTakeBack'
    | 'wouldAttackBoth'
    | 'nobodyCanTakeBack'
    | 'gainsTime'
    | 'attacksTwo';
  /** What the better move is about. The app shows the arrow for that move itself. */
  marks: Mark[];
  /** In how many moves the player could give mate. */
  moves?: number;
  /** Where the piece stands that would fall, or the pawn that would become a queen. */
  about?: Square;
  /** How much the better move brings, in pawns. The app does not show it. */
  wins: number;
}

/** A mate of the opponent that takes no longer still weighs as much as a queen. */
const LATE_MATE = 8;

/** Whatever the solution wins after so many half-moves is hard to see beforehand. */
const EARLY = 3;

/** What still falls within so many half-moves after the wrong move is not missed. */
const SOON = 6;

/**
 * What there is to say about a motif that the player has missed. A mate is a kind of its own. And
 * nothing is said about a piece that cannot leave: often it is only the better move that pins it.
 */
const inHindsight: Partial<Record<Motif['says'], Reason['says']>> = {
  getsThrough: 'wouldGetThrough',
  clearsTheWay: 'wouldClearTheWay',
  nobodyCanTakeBack: 'nobodyCanTakeBack',
  gainsTime: 'gainsTime',
  hasToMove: 'wouldHaveToMove',
  cannotTakeBack: 'couldNotTakeBack',
  attacksBoth: 'wouldAttackBoth',
  attacksTwo: 'attacksTwo',
  hasNoCover: 'wasUncovered',
  isWorthMore: 'couldTake',
  hasTooLittleCover: 'wasTooWeak',
};

/**
 * The reason why a move is wrong, as far as the solution alone can tell. The first kind that fits
 * counts. If there is nothing to say about that one, no other takes its place.
 */
export function reasonFor(wrong: Line, solution: Line): Reason | undefined {
  const better = solution.at(wrong.ply - 1);
  return mate(better) ?? (canTakeBack(wrong, better) ? takingBack(better) : winning(wrong, better));
}

/** Whether the solution alone proves a reason, whatever the engine finds. */
export const isProven = ({ kind }: Reason): boolean => kind === 'mate';

/** The solution gives mate. */
function mate(better: Line): Reason | undefined {
  const { position, ply } = better.last();
  const moves = Math.ceil((ply - better.ply) / 2);
  if (!position.isCheckmate() || moves > LONGEST_MATE) return undefined;
  const { board, turn } = better.position;
  return {
    kind: 'mate',
    says: moves === 1 ? 'mateAtOnce' : 'mateIn',
    pieces: [],
    marks: [circle(board.kingOf(opposite(turn))!)],
    moves,
    wins: Infinity,
  };
}

/** Whether the opponent has just taken something, and only the solution takes back. */
function canTakeBack(wrong: Line, better: Line): boolean {
  if (!better.ply) return false;
  const [last, first] = steps(better.back());
  const square = last!.to;
  return last!.taken !== undefined && first?.taken === square && wrong.lastMove!.to !== square;
}

/** The solution wins back what the opponent has just taken. */
function takingBack(better: Line): Reason | undefined {
  const { from, to } = better.rest[0]!;
  const wins = value(better.position, to);
  // Whoever takes back a pawn mostly wants something bigger, such as a new queen.
  if (wins < ENOUGH) return undefined;
  // If pieces are only exchanged there, the solution is about something else.
  if (exchangeFrom(better.position, from, to) <= 0 || isSecondary(better, wins)) return undefined;
  return {
    kind: 'takingBack',
    says: 'notTakenBack',
    pieces: [],
    marks: [circle(to)],
    about: to,
    wins,
  };
}

/** The solution wins a piece or a new queen, and a motif proves it. */
function winning(wrong: Line, solution: Line): Reason | undefined {
  // Whatever the opponent has just taken, the player could win something from here on.
  const better = Line.from(solution.position).followedBy(solution.rest);
  const motif = best(motifs(better, better.position.turn).filter((one) => isEarly(one, better)));
  const says = motif && inHindsight[motif.says];
  if (!says) return undefined;
  const total = won(better);
  if (motif.paysOff && motif.kind !== 'passedPawn' && total < ENOUGH) return undefined;
  if (isSecondary(better, motif.value)) return undefined;
  const about = motif.falls ?? pawnOf(motif, better);
  // Whoever takes the same piece with another one has not missed it.
  if (wrong.lastMove!.to === about) return undefined;
  const first = better.rest[0]!;
  const marks = motif.marks.filter(
    (mark) => mark.kind !== 'arrow' || mark.from !== first.from || mark.to !== first.to,
  );
  const isAttack = motif.kind === 'fork' || motif.kind === 'discoveredAttack';
  if (isAttack && attacksTheSame(wrong, first, marks)) return undefined;
  const isInCheck = motif.says === 'hasToMove' && motif.pieces[0] === 'king';
  if (isInCheck && !hasToMoveKing(better.forward().position)) return undefined;
  return {
    kind: 'winning',
    says,
    pieces: motif.pieces,
    marks,
    about,
    // As long as it has not paid off in the line, nobody can count it there.
    wins: motif.paysOff ? total : Math.max(total, motif.value),
  };
}

/** Whether the player can see it coming: with the first move, or if a pawn only has to run. */
function isEarly({ kind, ply, paysOff }: Motif, better: Line): boolean {
  // If the line ends before it pays off, that takes at least one move more.
  return (ply <= 1 || kind === 'passedPawn') && (paysOff ?? better.last().ply + 2) <= EARLY;
}

/**
 * Whether the same piece also attacks everything after the wrong move that it does after the better
 * one, or opens the same line. Then something else makes the difference.
 */
function attacksTheSame(wrong: Line, better: NormalMove, marks: Mark[]): boolean {
  const { from, to } = wrong.lastMove!;
  const attacks = (square: Square, target: Square) =>
    reach(wrong.position, square === better.to ? to : square).has(target);
  return (
    from === better.from &&
    marks.every((mark) => mark.kind !== 'arrow' || attacks(mark.from, mark.to))
  );
}

/** Whether nothing else helps against a check, such as putting a piece in between. */
const hasToMoveKing = (position: Chess): boolean =>
  choices(position).every(({ from }) => from === position.board.kingOf(position.turn));

/** Where the pawn stands before the first move that gets through after it. */
function pawnOf({ marks }: Motif, better: Line): Square {
  const { from } = marks.find((mark) => mark.kind === 'arrow')!;
  const first = better.rest[0]!;
  return from === first.to ? first.from : from;
}

/** What the player wins in a line from here to its end, in pawns. */
function won(line: Line): number {
  const player = line.position.turn;
  const { position, lastMove } = line.last();
  return kept(position, player, lastMove!.to) - balance(line.position, player);
}

/** Whether the solution goes on to win something bigger than what the reason speaks of. */
function isSecondary(better: Line, wins: number): boolean {
  const player = better.position.turn;
  const isBigger = (position: Chess, square: Square) => value(position, square) > wins;
  const takesMore = steps(better).some(
    ({ side, taken, before }) => side === player && taken !== undefined && isBigger(before, taken),
  );
  if (takesMore && won(better) - wins > ENOUGH) return true;
  // Where the line ends, a check may leave no time to save a bigger piece.
  const { position, lastMove } = better.last();
  const by = lastMove!.to;
  return (
    position.isCheck() &&
    [...reach(position, by).intersect(position.board[opposite(player)])].some(
      (target) => isBigger(position, target) && threatens(position, by, target),
    )
  );
}

/** Whether a reason still stands after what the engine has found about the wrong move. */
export function holds(reason: Reason, wrong: Line, { score, moves }: Finding): boolean {
  if (isProven(reason)) return true;
  const line = wrong.followedBy(moves);
  const mate = 'mate' in score && score.mate > 0 ? score.mate : Infinity;
  if (mate <= LONGEST_MATE) return false;
  const { position } = wrong.back();
  const player = position.turn;
  const about = reason.about!;
  if (position.board[player].has(about) ? promotes(line) : falls(line, about)) return false;
  // If the player loses more than that, the wrong move is wrong for another reason.
  const atEnd = balance(position, player) - balance(line.last().position, player);
  const loss = Math.max(
    lossesUntilQuiet(line)?.at(-1) ?? atEnd,
    mate <= LATE_MATE ? worth.queen : 0,
  );
  return loss - reason.wins < ENOUGH;
}

/** Whether the player gets a new piece anyway, with the wrong move or after it. */
function promotes(line: Line): boolean {
  return steps(line.back()).some(({ side, promotion }) => side !== line.position.turn && promotion);
}

/** Whether the player soon takes the piece on this square anyway. */
function falls(line: Line, square: Square): boolean {
  return steps(line)
    .slice(0, SOON)
    .some(({ side, taken }) => side !== line.position.turn && taken === square);
}
