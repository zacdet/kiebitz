import type { Chess } from 'chessops/chess';
import type { Role, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { LONGEST_MATE, lossesUntilQuiet } from './aftermath';
import { ENOUGH, exchange, exchangeFrom, value } from './material';
import { choices, play, steps, type Step } from './steps';

/** Why a move was wrong: what it loses. */
export interface Lost {
  kind: 'mateThreatened' | 'threatened' | 'newSquare';
  says: Lost['kind'];
  /** The piece that falls. Not there if it is mate. */
  pieces: Role[];
  /** Where it stands when it falls. */
  about?: Square;
}

/** To prove that a mate was a threat, the app looks at so many positions. More would hold it up. */
const POSITIONS = 5000;

/**
 * What a wrong move loses, if the board proves it after everything that the engine has found about
 * the position after it. The solution is there to compare. The app only speaks of a mate that was a
 * threat before, and of a piece that falls at once: with the reply.
 */
export function lostBy(wrong: Line, solution: Line, findings: Finding[]): Lost | undefined {
  const [first, ...others] = findings.map((finding) => lossIn(wrong, solution, finding));
  // Where it falls also tells of which kind it is.
  return others.every((other) => other && other.about === first?.about) ? first : undefined;
}

/** The same after one of the searches. */
function lossIn(wrong: Line, solution: Line, { score, moves }: Finding): Lost | undefined {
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
  const isNew = about === wrong.lastMove!.to;
  const wasThreat = threat && pays(threat) && !falls(solution.at(wrong.ply - 1), about);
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
 * does not get it back, and nothing bigger falls after it.
 */
function fallen(line: Line, { taken, before }: Step): Square | undefined {
  const losses = lossesUntilQuiet(line);
  if (taken === undefined || !losses) return undefined;
  const inTheEnd = losses.at(-1)!;
  // Every other half-move is the player's, and may win something back.
  const isForGood = [...losses.filter((_, i) => i % 2), inTheEnd].every((loss) => loss >= ENOUGH);
  const atOnce = Math.min(losses[0]!, value(before, taken));
  return isForGood && inTheEnd <= 2 * atOnce ? taken : undefined;
}

/** Whether a threat to take a piece wins it, and the player has nothing just as good in return. */
function pays({ from, to, before, after }: Step): boolean {
  const gain = exchangeFrom(before, from, to);
  const isAnswer = (answer: Step) =>
    answer.after.isCheckmate() ||
    (answer.to !== to && exchangeFrom(after, answer.from, answer.to) >= gain);
  return gain >= ENOUGH && !choices(after).some(isAnswer);
}

/** Whether a piece falls on a square after the better move as well, or still hangs at the end. */
function falls(better: Line, square: Square): boolean {
  const next = steps(better);
  const end = next.at(-1);
  return (
    next.some(({ taken }) => taken === square) || (!!end && exchange(end.after, square) >= ENOUGH)
  );
}
