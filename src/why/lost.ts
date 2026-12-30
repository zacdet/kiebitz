import type { Chess } from 'chessops/chess';
import type { Role, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Finding } from '../engine/engine';
import { LATE_MATE, LONGEST_MATE, lossesUntilQuiet } from './aftermath';
import { ENOUGH, exchange, exchangeFrom, value, worth } from './material';
import { choices, play, steps, type Step } from './steps';

/** Why a move was wrong: what it loses. */
export interface Lost {
  kind: 'mateThreatened' | 'threatened' | 'newSquare' | 'theirMotif' | 'trapped';
  says:
    | 'mateThreatened'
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
    | 'trapped';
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

/** To prove that a mate was a threat, the app looks at so many positions. More would hold it up. */
const POSITIONS = 5000;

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
    const wasThreat = isMate && threat && isMated(threat.after, mate - 1);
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

/**
 * The reply, but in the position before the wrong move, as if the player had left that one out. If
 * it is possible there, it was a threat. Whoever was in check had something else to do first.
 */
function asThreat({ from, to, promotion }: Step, wrong: Line): Step | undefined {
  const { position } = wrong.back();
  if (position.isCheck()) return undefined;
  const before = position.clone();
  before.turn = opposite(position.turn);
  before.epSquare = undefined;
  return before.isLegal({ from, to, promotion }) ? play(before, from, to) : undefined;
}

/**
 * Whether the side to move is mated in so many moves, whatever it answers. After that, the other
 * side gives check with every move.
 */
function isMated(position: Chess, moves: number): boolean {
  let looked = 0;
  const loses = (position: Chess, moves: number): boolean => {
    const answers = choices(position);
    return answers.length ? answers.every(({ after }) => wins(after, moves)) : position.isCheck();
  };
  const wins = (position: Chess, moves: number): boolean =>
    moves > 0 &&
    choices(position).some(
      ({ after }) => ++looked <= POSITIONS && after.isCheck() && loses(after, moves - 1),
    );
  return loses(position, moves);
}

/**
 * Where the piece stood that the reply takes, if it is most of what the wrong move loses: the player
 * does not get it back, no pawn becomes a queen there, and nothing bigger falls after it.
 */
function fallen(line: Line, { taken, promotion }: Step): Square | undefined {
  const losses = lossesUntilQuiet(line);
  if (taken === undefined || promotion || !losses) return undefined;
  const inTheEnd = losses.at(-1)!;
  // Every other half-move is the player's, and may win something back.
  const isForGood = [...losses.filter((_, i) => i % 2), inTheEnd].every((loss) => loss >= ENOUGH);
  return isForGood && inTheEnd <= 2 * losses[0]! ? taken : undefined;
}

/** How much a move wins on the square where it goes, in pawns. */
const gain = ({ from, to, before }: Step): number => exchangeFrom(before, from, to);

/** Whether a threat to take a piece wins it, and the player has nothing just as good in return. */
function pays(threat: Step): boolean {
  const wins = gain(threat);
  const isAnswer = (answer: Step) =>
    answer.after.isCheckmate() || (answer.to !== threat.to && gain(answer) >= wins);
  return wins >= ENOUGH && !choices(threat.after).some(isAnswer);
}

/** Whether a piece falls on a square after the better move as well, or still hangs at the end. */
function fallsAnyway(better: Line, square: Square): boolean {
  const next = steps(better);
  const end = next.at(-1);
  return (
    next.some(({ taken }) => taken === square) || (!!end && exchange(end.after, square) >= ENOUGH)
  );
}
