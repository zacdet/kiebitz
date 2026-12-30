import { between } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import type { Piece, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { LONGEST_MATE } from './aftermath';
import type { Lost } from './lost';
import { MateSearch } from './mate-search';
import { choices, play, steps, type Step } from './steps';

/** The app tries so many moves to find out where a mate comes from. More would hold it up. */
const MOVES = 20_000;

/**
 * How a blunder allows a mate that was no threat before, if the board proves it after what the
 * engine has found: the opponent gives check with every move, and it would not be mate without what
 * the sentence says.
 */
export function lostToMate(blunder: Line, { score, moves }: Finding): Lost | undefined {
  const mate = 'mate' in score ? score.mate : 0;
  if (mate <= 0 || mate > LONGEST_MATE) return undefined;
  const line = blunder.followedBy(moves);
  const next = steps(line);
  const end = line.last().position;
  const isForced = next.every(({ side, after }) => side === end.turn || after.isCheck());
  if (!end.isCheckmate() || !isForced) return undefined;
  const before = blunder.back().position;
  const { from, to } = blunder.lastMove!;
  const role = before.board.getRole(from)!;
  // The board shows that at once.
  if (role === 'king' && mate === 1) return undefined;
  const search = new MateSearch(MOVES);
  // Whoever was in check had to do something, so nobody can say what would have come without it.
  const left = before.isCheck() ? undefined : passed(before);
  if (left && isThreat(left, search)) return undefined;
  const says = role === 'king' ? 'walksIntoMate' : causeOf(next, from, to, end, search, left);
  // A search that has given up has not proved anything.
  if (!says || search.hasGivenUp) return undefined;
  return { kind: 'allowedMate', says, pieces: role === 'king' ? [] : [role] };
}

/** The position as if the player had left out the move. */
function passed(position: Chess): Chess {
  const after = position.clone();
  after.turn = opposite(position.turn);
  after.epSquare = undefined;
  return after;
}

/** Whether there is a mate already, whatever it begins with. A short one takes less time to find. */
function isThreat(position: Chess, search: MateSearch): boolean {
  for (let moves = 1; moves <= LONGEST_MATE; moves++)
    if (search.canMate(position, moves)) return true;
  return false;
}

/** What the piece that has moved has to do with the mate: that it has left, or where it stands now. */
function causeOf(
  next: Step[],
  from: Square,
  to: Square,
  end: Chess,
  search: MateSearch,
  left?: Chess,
): Lost['says'] | undefined {
  const [reply] = next;
  if (reply!.taken === to) return undefined;
  if (left) {
    const later = withoutPiece(left, from, reply!);
    if (later && search.isMated(later, (next.length - 1) / 2)) return 'heldOffMate';
    // It only takes longer then, so its new square is not what matters.
    if (later && search.isMated(later, LONGEST_MATE - 1)) return undefined;
  }
  if (next.some((step) => step.from === to || step.taken === to)) return undefined;
  const free = end.clone();
  free.board.take(to);
  const king = end.board.kingOf(end.turn)!;
  const ways = choices(free);
  if (!ways.length)
    return left && wouldHelp(free, from, end.board.get(to)!) ? 'heldOffMate' : undefined;
  if (ways.every((way) => way.from === king && way.to === to)) return 'takesFlight';
  const isInTheWay = (way: Step) => way.from !== king && between(way.from, way.to).has(to);
  return ways.every(isInTheWay) ? 'standsInTheWay' : undefined;
}

/** Whether it would be no mate if the piece still stood where it came from. */
function wouldHelp(end: Chess, from: Square, piece: Piece): boolean {
  if (end.board.occupied.has(from)) return false;
  const stayed = end.clone();
  stayed.board.set(from, piece);
  return !stayed.isCheckmate();
}

/** The position after the reply, if a piece had not been there at all. */
function withoutPiece(
  position: Chess,
  square: Square,
  { from, to, promotion }: Step,
): Chess | undefined {
  const free = position.clone();
  free.board.take(square);
  // A piece that has shielded the king cannot be left out. Nobody plays on when a king can be taken.
  const own = free.clone();
  own.turn = opposite(free.turn);
  if (own.isCheck() || !free.isLegal({ from, to, promotion })) return undefined;
  const { after } = play(free, from, to);
  return after.isCheck() ? after : undefined;
}
