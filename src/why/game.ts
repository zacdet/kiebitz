import { moveEquals } from 'chessops/util';
import type { Line } from '../board/line';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { endsInMate, lengthUntilQuiet, lossesUntilQuiet } from './aftermath';
import { lostToMate, wasMateThreat } from './allowed-mate';
import { timedSearch, TWICE } from './ask';
import { lostCover } from './cover';
import { named } from './kinds';
import { lostBy, lostPawn, type Lost } from './lost';
import { ENOUGH, won } from './material';
import { agreed, holds, reasonFor, type Missed } from './reason';
import { lostToMotif } from './their-motifs';

/** What the engine has found about a move in a game, looking at as many positions each time. */
export interface Look {
  /** In the position before it. */
  before: Finding;
  /** In the position after it. Missing if the game is over then. */
  after?: Finding;
}

/** Why a move in a game was wrong, as far as that is certain. All of it can be kept as JSON. */
export interface WhyBlunder {
  /** What it loses. */
  lost?: Lost;
  /** What the player has missed. */
  missed?: Missed;
}

/** Nothing follows once the game is over. */
const OVER: Finding = { score: { cp: 0 }, moves: [] };

/**
 * Asks the engine why a move in a game was wrong. As at puzzles, a reason has to stand twice: at
 * `NODES` positions and at twice as many. If the first look leads to none, there is no second one,
 * and whoever has had that look already can bring it along. Where the game has stopped before, but
 * has kept no reason, fewer kinds count. What the board shows next to the reply belongs to the first
 * look, because the reply on the board comes from there. The last look comes back as well: it says
 * which move was better, and what the engine expects after the blunder in the end, which may be
 * another reply. If the blunder is said to allow a mate, the engine also has to look at whether there
 * was one already, and then the app does not say so. If the engine does not work, or if nobody wants
 * to know any more, nothing comes back.
 */
export async function askInGame(
  move: Line,
  engine: Engine,
  { first, hasStopped, signal }: { first?: Look; hasStopped?: boolean; signal?: AbortSignal } = {},
): Promise<(WhyBlunder & { look: Look }) | undefined> {
  const where = hasStopped ? 'haltsWithoutReason' : 'games';
  // How the game really went on says nothing about the move.
  const played = move.withoutRest();
  const look = first ?? (await lookAt(played, NODES, engine, signal));
  if (!look) return undefined;
  const { lost, missed } = whyAfter(played, look, where);
  if (!lost && !missed) return { look };
  const deeper = await lookAt(played, TWICE, engine, signal);
  if (!deeper) return undefined;
  const why = whyAfter(played, deeper, where);
  // Both looks may find the same with different replies. The board shows the first one, so the
  // arrows have to be from there.
  const stands = agreed([lost, why.lost]) && lost;
  const isOld = stands?.kind === 'allowedMate' && (await wasMateThreat(played, engine, signal));
  if (isOld === undefined) return undefined;
  return {
    lost: isOld ? undefined : stands,
    missed: agreed([missed, why.missed]),
    look: deeper,
  };
}

/** Has the engine look at the positions before and after a move. */
export async function lookAt(
  move: Line,
  nodes: number,
  engine: Engine,
  signal?: AbortSignal,
): Promise<Look | undefined> {
  const before = await timedSearch(engine, move.back().position, nodes, signal);
  const after = before && (await timedSearch(engine, move.position, nodes, signal));
  return before && (after || move.position.isEnd()) ? { before, after } : undefined;
}

/** Why it was wrong after one look. There is no solution in a game: the best line stands in. */
function whyAfter(
  move: Line,
  { before, after = OVER }: Look,
  where: 'games' | 'haltsWithoutReason',
): WhyBlunder {
  const best = solution(move.back(), before);
  // Whoever plays the best move or would be mated anyway loses and misses nothing.
  const isMated = 'mate' in before.score && before.score.mate < 0;
  if (isMated || moveEquals(best.rest[0]!, move.lastMove!)) return {};
  const lost =
    named(where, lostBy(move, best, after)) ??
    named(where, lostToMate(move, after)) ??
    named(where, lostToMotif(move, after)) ??
    named(where, unlessItIsMore(before, after, lostCover(move, best, after))) ??
    named(where, unlessItIsMore(before, after, lostPawn(move, best, after)));
  const missed = named(where, reasonFor(move, best));
  const isPiece = lost?.about !== undefined;
  return {
    lost: isPiece && losesAsMuch(best, move.followedBy(after.moves)) ? undefined : lost,
    missed: missed && holds(missed, move, after) ? missed : undefined,
  };
}

/** From so many hundredths of a pawn on, a blunder has to cost more than one single pawn. */
const MORE_THAN_A_PAWN = 500;

/** A reason, unless it is about a pawn and the engine says that much more is lost. */
function unlessItIsMore(before: Finding, after: Finding, lost?: Lost): Lost | undefined {
  if (lost?.pieces[0] !== 'pawn') return lost;
  // Each score is for whoever moves then.
  const costs = inPawns(before) + inPawns(after);
  return costs < MORE_THAN_A_PAWN ? lost : undefined;
}

/** A score in hundredths of a pawn. A mate is worth more than any of them. */
const inPawns = ({ score }: Finding): number =>
  'cp' in score ? score.cp : Math.sign(score.mate) * Infinity;

/**
 * Whether the best line loses about as much as what follows the blunder. At a puzzle nobody has to
 * compare: what the solution gives up pays off, be it after its last move.
 */
function losesAsMuch(best: Line, blunder: Line): boolean {
  if (best.last().position.isCheckmate()) return false;
  const anyway = -won(best);
  return anyway >= ENOUGH && lossesUntilQuiet(blunder)!.at(-1)! - anyway < ENOUGH;
}

/** The best line up to mate, or until nothing is taken for a while. What follows is another story. */
function solution(before: Line, finding: Finding): Line {
  const line = before.followedBy(finding.moves);
  if (endsInMate(line, finding)) return line;
  return before.followedBy(finding.moves.slice(0, lengthUntilQuiet(line)));
}
