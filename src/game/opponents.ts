import { makeFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import type { Line } from '../board/line';
import type { ComparingEngine, Finding, Score } from '../engine/engine';
import { lot } from '../session/lot';

/** Somebody to play against. */
export interface Opponent {
  /** How well it plays, from 0 to 20, the way Stockfish counts that. At 20 it does its best. */
  skill: number;
}

/** From the weakest to the strongest. */
export const opponents: readonly Opponent[] = [0, 3, 8, 20].map((skill) => ({ skill }));

/** Goes up whenever any of the opponents plays differently than before. */
export const OPPONENTS_VERSION = 0;

const BEST = 20;

/** So many half-moves belong to the opening, where an opponent varies more than later on. */
const OPENING = 8;

/** In the opening, a move may be worse than the best one by so many hundredths of a pawn. */
const HARDLY_WORSE = 30;

/** At most so many positions for each move, which is a third of a second on a fast Mac. */
const NODES = 250_000;

/**
 * The move that an opponent makes at the end of this line. The same line and lot always lead to the
 * same one. There is none if the game is over, if the search was called off, or if the engine does
 * not work.
 */
export async function reply(
  opponent: Opponent,
  line: Line,
  gameLot: string,
  engine: ComparingEngine,
  signal?: AbortSignal,
): Promise<NormalMove | undefined> {
  const { skill } = opponent;
  const isBest = skill === BEST;
  const count = line.ply < OPENING ? Infinity : isBest ? 1 : 4;
  // Stockfish as well goes by what it sees that many half-moves ahead.
  const depth = isBest ? undefined : 1 + skill;
  const found = await engine.bestMoves(line, count, NODES, signal, depth);
  const position = makeFen(line.position.toSetup());
  return choose(opponent, found, line.ply, (index) => lot(`${gameLot} ${position} ${index}`));
}

/**
 * Which of the moves that the engine has found after so many half-moves the opponent makes. `draw`
 * gives each of them a number from 0 up to 1.
 */
export function choose(
  { skill }: Opponent,
  found: readonly Finding[],
  ply: number,
  draw: (index: number) => number,
): NormalMove | undefined {
  const scores = found.map(({ score }) => inPawns(score));
  const top = Math.max(...scores);
  // This is how Stockfish makes itself weaker, see `Skill::pick_best` in its `search.cpp`: every
  // move moves up most of the way to the best one, and then some more by chance.
  const weakness = (120 - 2 * skill) / 128;
  const reach = Math.min(top - Math.min(...scores), 70);
  const luck = scores.map((score, index) => {
    if (ply < OPENING) return top - score <= HARDLY_WORSE ? draw(index) : -Infinity;
    if (skill === BEST) return score;
    return score + weakness * (top - score + reach * draw(index));
  });
  return found[luck.indexOf(Math.max(...luck))]?.moves[0];
}

/** In hundredths of a pawn. Any mate is worth more than all pieces, and a quick one the most. */
function inPawns(score: Score): number {
  if ('cp' in score) return score.cp;
  return Math.sign(score.mate) * 100 * (1000 - Math.abs(score.mate));
}
