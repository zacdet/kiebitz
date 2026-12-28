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

/** The opponent with this number, from 1 on. */
export const opponentWith = (number: number): Opponent => opponents[number - 1]!;

const BEST = 20;

/** For so many half-moves from the start of a game, an opponent varies more than later on. */
const VARIED = 8;

/** Up to then, a move may be worse than the best one by so many hundredths of a pawn. */
const HARDLY_WORSE = 30;

/**
 * Later on, a move can gain at most so many of them by luck. Stockfish itself takes the value of a
 * pawn in its own count. In the scores that it tells us, that is between 61 and 73.
 */
const MOST_LUCK = 70;

/** At most so many positions for each move, which is a third of a second on a fast Mac. */
const NODES = 250_000;

/**
 * The move that an opponent makes at the end of this line. The same line and lot always lead to the
 * same one. There is none if the game is over, if the search was called off, or if the engine does
 * not work.
 */
export async function moveOf(
  opponent: Opponent,
  line: Line,
  gameLot: string,
  engine: ComparingEngine,
  signal?: AbortSignal,
): Promise<NormalMove | undefined> {
  const { skill } = opponent;
  const isBest = skill === BEST;
  // After the first moves, the best one leaves nothing to chance. The others draw from four moves
  // and go by what they see so many half-moves ahead, as in Stockfish.
  const count = line.ply < VARIED ? Infinity : isBest ? 1 : 4;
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
  const scores = found.map(({ score }) => worth(score));
  const top = Math.max(...scores);
  // This is how Stockfish makes itself weaker, see `Skill::pick_best` in its `search.cpp`: every
  // move moves up most of the way to the best one, and then some more by chance.
  const weakness = (120 - 2 * skill) / 128;
  const reach = Math.min(top - Math.min(...scores), MOST_LUCK);
  const luck = scores.map((score, index) => {
    if (ply < VARIED) return top - score <= HARDLY_WORSE ? draw(index) : -Infinity;
    return score + weakness * (top - score + reach * draw(index));
  });
  return found[luck.indexOf(Math.max(...luck))]?.moves[0];
}

/** In hundredths of a pawn. Any mate is worth more than all pieces, and a quick one the most. */
function worth(score: Score): number {
  if ('cp' in score) return score.cp;
  return Math.sign(score.mate) * 100 * (1000 - Math.abs(score.mate));
}
