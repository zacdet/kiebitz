import type { Role, Square } from 'chessops/types';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Finding } from '../engine/engine';
import { LATE_MATE, LONGEST_MATE, lossesUntilQuiet, QUIET } from './aftermath';
import { balance, ENOUGH, exchange, exchangeFrom, value, won, worth } from './material';
import { MateSearch } from './mate-search';
import { choices, play, steps, withoutMove, type Step } from './steps';

/** Why a move was wrong: what it loses. */
export interface Lost {
  kind:
    | 'mateThreatened'
    | 'threatened'
    | 'newSquare'
    | 'theirMotif'
    | 'trapped'
    | 'allowedMate'
    | 'cover'
    | 'pawnThreatened';
  says:
    | 'mateThreatened'
    | 'heldOffMate'
    | 'walksIntoMate'
    | 'takesEscape'
    | 'standsInTheWay'
    | 'threatened'
    | 'newSquare'
    | 'theirsGetsThrough'
    | 'theirsClearsTheWay'
    | 'theirsGainsTime'
    | 'yoursHasToMove'
    | 'yoursCannotTakeBack'
    | 'yoursCannotLeave'
    | 'theirsAttacksBoth'
    | 'theirsAttacksTwo'
    | 'trapped'
    | 'covered'
    | 'coveredBySame'
    | 'stoodInFront'
    | 'sameInFront';
  /** The pieces for the gaps in the sentence, in this order. Others that take part may follow. */
  pieces: Role[];
  /**
   * Where the piece that falls stands when the reply comes, or after it the pawn that gets through.
   * Not there for a mate.
   */
  about?: Square;
  /** What the board shows next to the reply. Not every reason has something to show. */
  marks?: Mark[];
}

/** To prove that a mate was a threat, the app tries so many moves. More would hold it up. */
const MOVES = 5000;

/**
 * What a wrong move loses, if the board proves it after what the engine has found in the position
 * after it. The solution is there to compare. This only finds a mate that was a threat before, and a
 * piece that falls at once: with the reply.
 */
export function lostBy(wrong: Line, solution: Line, { score, moves }: Finding): Lost | undefined {
  const line = wrong.followedBy(moves);
  const [reply] = steps(line);
  const mate = 'mate' in score ? score.mate : 0;
  // Whoever gives mate in the end loses nothing.
  if (!reply || mate < 0) return undefined;
  const threat = asThreat(reply, wrong);
  if (mate > 0 && mate <= LONGEST_MATE) {
    const isMate = line.last().position.isCheckmate();
    const wasThreat = isMate && threat && new MateSearch(MOVES).isMated(threat.after, mate - 1);
    return wasThreat ? { kind: 'mateThreatened', says: 'mateThreatened', pieces: [] } : undefined;
  }
  const about = fallen(line, reply);
  if (about === undefined) return undefined;
  const isMatedLater = mate > 0 && mate <= LATE_MATE;
  if (isMatedLater && value(reply.before, about) < worth.queen) return undefined;
  const isNew = about === wrong.lastMove!.to;
  const wasThreat =
    threat &&
    pays(threat) &&
    // If less than half of it was a threat, the move has given up something bigger.
    gain(reply) <= 2 * gain(threat) &&
    !fallsAnyway(solution.at(wrong.ply - 1), about);
  if (!isNew && !wasThreat) return undefined;
  const kind = isNew ? 'newSquare' : 'threatened';
  return { kind, says: kind, pieces: [reply.before.board.getRole(about)!], about };
}

/** The reply, but as if the player had left out the wrong move. If it is possible, it was a threat. */
function asThreat({ from, to, promotion }: Step, wrong: Line): Step | undefined {
  const before = withoutMove(wrong);
  return before?.isLegal({ from, to, promotion }) ? play(before, from, to) : undefined;
}

/**
 * Where the piece stood that the reply takes, if it is most of what the wrong move loses: the player
 * does not get it back, no pawn becomes a queen there, and nothing bigger falls after it.
 */
export function fallen(line: Line, { taken, promotion }: Step, pawns = ENOUGH): Square | undefined {
  const losses = lossesUntilQuiet(line);
  if (taken === undefined || promotion || !losses) return undefined;
  const inTheEnd = losses.at(-1)!;
  // Every other half-move is the player's, and may win something back.
  const isForGood = [...losses.filter((_, i) => i % 2), inTheEnd].every((loss) => loss >= pawns);
  return isForGood && inTheEnd <= 2 * losses[0]! ? taken : undefined;
}

/** How much a move wins on the square where it goes, in pawns. */
const gain = ({ from, to, before }: Step): number => exchangeFrom(before, from, to);

/**
 * The same from a loss of a single pawn on, only in games. Where a piece falls and only a pawn is
 * missing in the end, it is about the piece, if that would have been lost for good before.
 */
export function lostPawn(blunder: Line, best: Line, { score, moves }: Finding): Lost | undefined {
  const line = blunder.followedBy(moves);
  const [reply] = steps(line);
  if (!reply || 'mate' in score) return undefined;
  const about = fallen(line, reply, worth.pawn);
  if (about === undefined) return undefined;
  // If it takes the piece that has just moved, nothing was there to take before.
  const threat = asThreat(reply, blunder);
  if (!threat || !pays(threat, Math.min(value(reply.before, about), ENOUGH))) return undefined;
  if (fallsAnyway(best.at(blunder.ply - 1), about, worth.pawn)) return undefined;
  if (!isAboutPawn(line, best)) return undefined;
  const pieces = [reply.before.board.getRole(about)!];
  return { kind: 'pawnThreatened', says: 'threatened', pieces, about };
}

/**
 * Whether a blunder that loses a pawn is about that pawn: nothing bigger falls later on, and the best
 * move does not win more than that, or lose as much.
 */
export function isAboutPawn(line: Line, best: Line): boolean {
  const { position: before } = line.back();
  const losses = steps(line).map(
    ({ after }) => balance(before, before.turn) - balance(after, before.turn),
  );
  const isMore = losses.map((loss) => loss > ENOUGH);
  // For a while, or at the end.
  const staysMore = isMore.some((_, i) => isMore.slice(i, i + QUIET).every(Boolean));
  const wins = best.last().position.isCheckmate() ? Infinity : won(best);
  return !staysMore && wins <= worth.pawn && wins > -worth.pawn;
}

/** Whether a threat to take a piece wins it, and the player has nothing just as good in return. */
function pays(threat: Step, pawns = ENOUGH): boolean {
  const wins = gain(threat);
  const isAnswer = (answer: Step) =>
    answer.after.isCheckmate() || (answer.to !== threat.to && gain(answer) >= wins);
  return wins >= pawns && !choices(threat.after).some(isAnswer);
}

/** Whether a piece falls on a square after the better move as well, or still hangs at the end. */
export function fallsAnyway(better: Line, square: Square, pawns = ENOUGH): boolean {
  const next = steps(better);
  const end = next.at(-1);
  return (
    next.some(({ taken }) => taken === square) || (!!end && exchange(end.after, square) >= pawns)
  );
}
