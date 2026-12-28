import { moveEquals } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { lengthUntilQuiet, LONGEST_MATE } from './aftermath';
import { lostBy, type Lost } from './lost';
import { agreed, holds, reasonFor, type Missed, type Reason } from './reason';

/** What the engine has found about a move in a game, looking at as many positions each time. */
export interface Look {
  /** In the position before it. */
  before: Finding;
  /** In the position after it. Missing if the game is over then. */
  after?: Finding;
}

/** Nothing follows once the game is over. */
const OVER: Finding = { score: { cp: 0 }, moves: [] };

/**
 * The kinds of reasons that the app names in games. For each, at least 54 of 60 drawn blunders were
 * right. `pnpm why:sample --games` draws them.
 */
const kinds = new Set<Reason['kind']>([
  'mateThreatened',
  'threatened',
  'newSquare',
  'mate',
  'takingBack',
  'winning',
]);

/** Why a move in a game was wrong. All of it can be kept as JSON. */
export interface WhyWrong {
  /** What it loses. */
  lost?: Lost;
  /** What the player has missed. */
  missed?: Missed;
}

/**
 * Why a move in a game was wrong, as far as every look says the same. The first one can be as short
 * as after a wrong move at a puzzle. Only if it finds something does it take a second one, at twice
 * as many positions: without that, no reason is certain.
 */
export function whyInGame(move: Line, looks: Look[]): WhyWrong {
  const found = looks.map((look) => whyAfter(move, look));
  return {
    lost: agreed(found.map(({ lost }) => lost)),
    missed: agreed(found.map(({ missed }) => missed)),
  };
}

/** The same after one look. There is no solution in a game: the engine's best line stands in. */
function whyAfter(move: Line, { before, after = OVER }: Look): WhyWrong {
  const best = solution(move.back(), before);
  // Whoever plays the best move or would be mated anyway loses and misses nothing.
  const isMated = 'mate' in before.score && before.score.mate < 0;
  if (isMated || moveEquals(best.rest[0]!, move.lastMove!)) return {};
  const lost = lostBy(move, best, after);
  const missed = reasonFor(move, best);
  return {
    lost: lost && kinds.has(lost.kind) ? lost : undefined,
    missed: missed && kinds.has(missed.kind) && holds(missed, move, after) ? missed : undefined,
  };
}

/** The best line up to mate, or until nothing is taken for a while. What follows is another story. */
function solution(before: Line, { score, moves }: Finding): Line {
  const line = before.followedBy(moves);
  const isMate = 'mate' in score && score.mate > 0 && score.mate <= LONGEST_MATE;
  return isMate ? line : before.followedBy(moves.slice(0, lengthUntilQuiet(line)));
}
