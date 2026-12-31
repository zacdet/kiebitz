import { between } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import type { Square } from 'chessops/types';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { LATE_MATE } from './aftermath';
import { fallen, fallsAnyway, isAboutPawn, type Lost } from './lost';
import { ENOUGH, exchangeFrom, value } from './material';
import { choices, reach, steps, withoutMove } from './steps';

/**
 * What a blunder loses because the piece that has moved is gone from where it stood: it has covered
 * what falls with the reply, or it has stood in front of it. The board has to prove both: with that
 * piece in its old place nothing could be won there, and without it something could. This can also be
 * about a single pawn.
 */
export function lostCover(blunder: Line, best: Line, finding: Finding): Lost | undefined {
  const { score, moves } = finding;
  const line = blunder.followedBy(moves);
  const [reply] = steps(line);
  // Whoever was in check had to do something, so nobody can say what would have come without it.
  const unmoved = withoutMove(blunder);
  if (reply?.taken === undefined || !unmoved) return undefined;
  if ('mate' in score && score.mate <= LATE_MATE) return undefined;
  const { taken } = reply;
  const { from, to } = blunder.lastMove!;
  const pawns = Math.min(value(reply.before, taken), ENOUGH);
  if (taken === to || fallen(line, reply, pawns) === undefined) return undefined;
  if (fallsAnyway(best.at(blunder.ply - 1), taken, pawns)) return undefined;
  if (pawns < ENOUGH && !isAboutPawn(line, best)) return undefined;
  const gone = unmoved.clone();
  gone.board.take(from);
  if (hangs(unmoved, taken, pawns) || !hangs(gone, taken, pawns)) return undefined;
  const role = unmoved.board.getRole(from)!;
  const falls = reply.before.board.getRole(taken)!;
  const { position } = blunder;
  // In castling, the king does not stand where its move goes.
  const now = role === 'king' ? position.board.kingOf(unmoved.board.getColor(from)!)! : to;
  const isSame = role === falls;
  const pieces = isSame ? [falls] : [falls, role];
  // A piece in front may also cover the one behind it. But as long as it stood there, the reply was
  // not possible at all.
  if (between(reply.from, taken).has(from))
    return { kind: 'cover', says: isSame ? 'sameInFront' : 'stoodInFront', pieces, about: taken };
  if (reach(unmoved, from).has(taken) && !reach(position, now).has(taken))
    return { kind: 'cover', says: isSame ? 'coveredBySame' : 'covered', pieces, about: taken };
  return undefined;
}

/** Whether the side to move wins so many pawns by taking on a square, whatever takes first. */
const hangs = (position: Chess, square: Square, pawns: number): boolean =>
  choices(position, 'captures').some(
    ({ from, to }) => to === square && exchangeFrom(position, from, to) >= pawns,
  );
