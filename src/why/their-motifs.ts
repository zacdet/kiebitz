import type { Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Finding } from '../engine/engine';
import { LATE_MATE, LONGEST_MATE, lossesUntilQuiet } from './aftermath';
import type { Lost } from './lost';
import { ENOUGH, exchange, value, worth } from './material';
import { best, circle, motifs, type Kind, type Motif } from './motifs';
import { threatens } from './outcome';
import { choices, reach, steps, type Step } from './steps';

/** The motifs that the app speaks of if they work for the opponent. */
const kinds = new Set<Kind>(['passedPawn', 'discoveredAttack', 'skewer', 'pin', 'fork']);

/** What it says about them then. It has no words for the others. */
const against: Partial<Record<Motif['says'], Lost['says']>> = {
  getsThrough: 'theirsGetsThrough',
  clearsTheWay: 'theirsClearsTheWay',
  gainsTime: 'theirsGainsTime',
  hasToMove: 'yoursHasToMove',
  cannotTakeBack: 'yoursCannotTakeBack',
  cannotLeave: 'yoursCannotLeave',
  attacksBoth: 'theirsAttacksBoth',
  attacksTwo: 'theirsAttacksTwo',
};

/** With their second move at the latest it has to pay off. What takes longer is hard to see. */
const EARLY = 3;

/**
 * What a blunder loses because of the reply, if the board proves it after what the engine has found:
 * the reply begins a motif, or it attacks a piece that cannot get away.
 */
export function lostToMotif(blunder: Line, { score, moves }: Finding): Lost | undefined {
  const mate = 'mate' in score ? score.mate : 0;
  const losses = lossesUntilQuiet(blunder.followedBy(moves));
  // A mate goes before everything else.
  if (mate < 0 || (mate > 0 && mate <= LONGEST_MATE) || !losses) return undefined;
  const line = Line.from(blunder.position).followedBy(moves);
  const next = steps(line);
  const isMost = (falls: number, paysOff: number) =>
    losses.at(-1)! - falls < ENOUGH &&
    isForGood(losses, next, paysOff) &&
    // If a mate comes soon after, only a queen matters as much.
    !(mate > 0 && mate <= LATE_MATE && falls < worth.queen - worth.pawn);
  return motif(line, isMost) ?? trapped(next, isMost);
}

/**
 * Whether so many pawns are most of what the blunder loses, and the player does not get them back
 * later on. They are lost once so many half-moves are over.
 */
type IsMost = (falls: number, paysOff: number) => boolean;

/** In the middle of an exchange nothing counts yet. */
const isForGood = (losses: number[], next: Step[], paysOff: number): boolean =>
  losses.every((loss, i) => {
    const isTakenBack = next[i + 1]?.to === next[i]!.to;
    return i < paysOff - 1 || isTakenBack || loss >= ENOUGH;
  });

/** The reply begins a motif. */
function motif(line: Line, isMost: IsMost): Lost | undefined {
  const early = motifs(line, line.position.turn).filter(
    ({ kind, ply, paysOff = Infinity }) => kinds.has(kind) && ply <= 1 && paysOff <= EARLY,
  );
  const first = best(early);
  // A fork is what the piece that has just moved does itself, so it goes before what wins the same.
  const found =
    early.find(
      ({ kind, falls, paysOff }) =>
        kind === 'fork' && falls === first?.falls && paysOff === first?.paysOff,
    ) ?? first;
  const says = found && against[found.says];
  if (!says || !isMost(found.value, found.paysOff!)) return undefined;
  const { pieces } = found;
  const [reply] = line.rest;
  return {
    kind: 'theirMotif',
    says,
    // The sentence does not name the piece that has had something in its way.
    pieces: found.says === 'clearsTheWay' ? [pieces[0]!, pieces[2]!, pieces[1]!] : pieces,
    about: found.falls ?? reply!.to,
    marks: found.marks.flatMap((mark): Mark[] => {
      if (mark.kind !== 'arrow') return [mark];
      // A pawn that gets through has already made its first step.
      const from = found.kind === 'passedPawn' ? reply!.to : mark.from;
      return from === mark.to ? [] : [theirs(from, mark.to)];
    }),
  };
}

/** The reply attacks a piece that falls where it stands, because each of its moves loses it, too. */
function trapped([reply, answer, next]: Step[], isMost: IsMost): Lost | undefined {
  const square = next?.taken;
  if (square === undefined) return undefined;
  const { to: by, side, before, after } = reply!;
  // Where the player takes the attacker, the piece falls for another reason.
  if (answer!.taken === by || !reach(after, by).has(square)) return undefined;
  const again = after.clone();
  again.turn = side;
  if (exchange(before, square) >= ENOUGH || exchange(again, square) < ENOUGH) return undefined;
  // Maybe it only stays there because of its king, or because another piece needs help as well.
  if (after.isCheck() || after.ctx().blockers.has(square)) return undefined;
  const others = after.board[opposite(side)].without(square);
  if ([...others.intersect(reach(after, by))].some((other) => threatens(after, by, other)))
    return undefined;
  const isLostAnyway = choices(after)
    .filter(({ from }) => from === square)
    .every((away) => {
      const gets = away.taken === undefined ? 0 : value(after, away.taken);
      return exchange(away.after, away.to) - gets >= ENOUGH;
    });
  const role = after.board.getRole(square)!;
  if (!isLostAnyway || !isMost(worth[role], EARLY)) return undefined;
  return {
    kind: 'trapped',
    says: 'trapped',
    pieces: [role],
    about: square,
    marks: [theirs(by, square), circle(square)],
  };
}

const theirs = (from: Square, to: Square): Mark => ({ kind: 'arrow', from, to, theirs: true });
