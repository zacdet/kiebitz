import { between } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import type { Piece, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { Line } from '../board/line';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { LONGEST_MATE } from './aftermath';
import { timedSearch } from './ask';
import type { Lost } from './lost';
import { MateSearch } from './mate-search';
import { choices, play, steps, withoutMove, type Step } from './steps';

/**
 * The app tries so many moves to find out where a mate comes from. More would hold it up. It takes
 * more than for a mate that was a threat, because here no first move of the opponent is given.
 */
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
  const end = line.last().position;
  const isForced = steps(line).every(({ side, after }) => side === end.turn || after.isCheck());
  if (!end.isCheckmate() || !isForced) return undefined;
  const { from, to } = blunder.lastMove!;
  const role = blunder.back().position.board.getRole(from)!;
  const isKing = role === 'king';
  // The board shows that at once.
  if (isKing && mate === 1) return undefined;
  const search = new MateSearch(MOVES);
  // Whoever was in check had to do something, so nobody can say what would have come without it.
  const unmoved = withoutMove(blunder);
  if (unmoved && isThreat(unmoved, search)) return undefined;
  const says = isKing ? 'walksIntoMate' : causeOf(line, search, unmoved);
  // A search that has given up has not proved anything.
  if (!says || search.hasGivenUp) return undefined;
  // A pawn that has become something else stands there as that.
  const piece = says === 'heldOffMate' ? role : blunder.position.board.getRole(to)!;
  return { kind: 'allowedMate', says, pieces: isKing ? [] : [piece] };
}

/**
 * Whether the opponent could have forced mate without the blunder as well, also with moves that do
 * not give check. The board alone takes too long to find those, so the engine looks. Nobody knows if
 * it does not work, or if nobody wants to know any more.
 */
export async function wasMateThreat(
  blunder: Line,
  engine: Engine,
  signal?: AbortSignal,
): Promise<boolean | undefined> {
  const unmoved = withoutMove(blunder);
  if (!unmoved || unmoved.isEnd()) return false;
  const found = await timedSearch(engine, unmoved, NODES, signal);
  if (!found || signal?.aborted) return undefined;
  const mate = 'mate' in found.score ? found.score.mate : 0;
  return mate > 0 && mate <= LONGEST_MATE;
}

/** Whether there is a mate already, whatever it begins with. A short one takes less time to find. */
function isThreat(position: Chess, search: MateSearch): boolean {
  for (let moves = 1; moves <= LONGEST_MATE; moves++)
    if (search.canMate(position, moves)) return true;
  return false;
}

/**
 * What the piece that has moved last has to do with the mate that follows: that it has left, or
 * where it stands now. The position before that is there to compare, as if it had not moved.
 */
function causeOf(line: Line, search: MateSearch, unmoved?: Chess): Lost['says'] | undefined {
  const { from, to } = line.lastMove!;
  const next = steps(line);
  const [reply] = next;
  if (reply!.taken === to) return undefined;
  if (unmoved) {
    const later = withoutPiece(unmoved, from, reply!);
    if (later && search.isMated(later, (next.length - 1) / 2))
      // If the king could go where the piece stands now, that is to blame as well.
      return canKingGo(later, to) ? undefined : 'heldOffMate';
    // It only takes longer then, so its new square is not what matters.
    if (later && search.isMated(later, LONGEST_MATE - 1)) return undefined;
  }
  if (next.some((step) => step.from === to || step.taken === to)) return undefined;
  const end = line.last().position;
  const free = end.clone();
  free.board.take(to);
  const ways = choices(free);
  if (!ways.length)
    return unmoved && wouldHelp(free, from, unmoved.board.get(from)!) ? 'heldOffMate' : undefined;
  const king = end.board.kingOf(end.turn)!;
  if (ways.every((way) => way.from === king && way.to === to)) return 'takesEscape';
  const isInTheWay = (way: Step) => way.from !== king && between(way.from, way.to).has(to);
  return ways.every(isInTheWay) ? 'standsInTheWay' : undefined;
}

const canKingGo = (position: Chess, to: Square): boolean =>
  position.dests(position.board.kingOf(position.turn)!).has(to);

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
  const { after } = play(free, from, to, promotion);
  return after.isCheck() ? after : undefined;
}
