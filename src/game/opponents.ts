import { makeFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import type { Line } from '../board/line';
import { NODES, type ComparingEngine, type Finding, type Score } from '../engine/engine';
import { lot } from '../session/lot';

/** Somebody to play against. */
export type Opponent =
  /**
   * Draws from all moves, and hardly looks at what they lose: a move becomes e times as rare for
   * every so many hundredths of a pawn that it is worse than the best one.
   */
  | { kind: 'careless'; carelessness: number }
  /** Draws from the best moves, the way Stockfish does with this `Skill Level`, from 0 to 19. */
  | { kind: 'skilled'; skill: number }
  /** Makes the best move. Only the first few of a game vary. */
  | { kind: 'best' };

/** From the weakest to the strongest. */
export const opponents: readonly Opponent[] = [
  { kind: 'careless', carelessness: 1450 },
  { kind: 'careless', carelessness: 400 },
  { kind: 'careless', carelessness: 205 },
  { kind: 'careless', carelessness: 105 },
  { kind: 'skilled', skill: 1 },
  { kind: 'skilled', skill: 3 },
  { kind: 'skilled', skill: 5 },
  { kind: 'best' },
];

/** Goes up whenever any of the opponents plays differently than before. */
export const OPPONENTS_VERSION = 1;

/** The opponent with this number, from 1 on. */
export const opponentWith = (number: number): Opponent => opponents[number - 1]!;

/**
 * For so many half-moves from the start of a game, all but the careless ones draw from more moves
 * than later on, or every game would begin the same way.
 */
const VARIED = 8;

/** Up to then, their move may be worse than the best one by so many hundredths of a pawn. */
const HARDLY_WORSE = 30;

/**
 * Later on, a move can gain at most so many of them by luck. Stockfish itself takes the value of a
 * pawn in its own count. In the scores that it tells us, that is between 61 and 73.
 */
const MOST_LUCK = 70;

/** A careless opponent looks no further than the reply to its move. */
const UP_TO_THE_REPLY = 2;

/** If something of its own has just been taken, it looks so many times as closely. */
const CLOSER = 20;

/** No loss counts for more than so many hundredths of a pawn, so even a mate can be missed. */
const MOST_LOSS = 2000;

/** Some searches never get to the end of their depth, so they stop after so many positions. */
const ENOUGH = 250_000;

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
  const { count, nodes, depth } = questionOf(opponent, line);
  const found = await engine.bestMoves(line, count, nodes, signal, depth);
  const position = makeFen(line.position.toSetup());
  return choose(opponent, line, found, (index) => lot(`${gameLot} ${position} ${index}`));
}

/** For how many moves an opponent asks the engine, and how far the engine is to look at most. */
function questionOf(
  opponent: Opponent,
  { ply }: Line,
): { count: number; nodes: number; depth?: number } {
  switch (opponent.kind) {
    case 'careless':
      return { count: Infinity, nodes: ENOUGH, depth: UP_TO_THE_REPLY };
    case 'skilled':
      // As in Stockfish, which also draws from four moves
      return { count: ply < VARIED ? Infinity : 4, nodes: ENOUGH, depth: 1 + opponent.skill };
    case 'best':
      return { count: ply < VARIED ? Infinity : 1, nodes: NODES };
  }
}

/**
 * Which of the moves that the engine has found at the end of this line the opponent makes. `draw`
 * gives each of them a number from 0 up to 1.
 */
export function choose(
  opponent: Opponent,
  line: Line,
  found: readonly Finding[],
  draw: (index: number) => number,
): NormalMove | undefined {
  const scores = found.map(({ score }) => worth(score));
  const top = Math.max(...scores);
  const luck = scores.map((score, index) => {
    if (opponent.kind === 'careless') {
      const carelessness = opponent.carelessness / (hasLostSomething(line) ? CLOSER : 1);
      // With this kind of luck, each move comes as often as it should, see
      // https://en.wikipedia.org/wiki/Gumbel_distribution
      return -Math.min(top - score, MOST_LOSS) / carelessness - Math.log(-Math.log(draw(index)));
    }
    if (line.ply < VARIED) return top - score <= HARDLY_WORSE ? draw(index) : -Infinity;
    if (opponent.kind === 'best') return score;
    // This is how Stockfish makes itself weaker, see `Skill::pick_best` in its `search.cpp`: every
    // move moves up most of the way to the best one, and then some more by chance.
    const weakness = (120 - 2 * opponent.skill) / 128;
    const reach = Math.min(top - Math.min(...scores), MOST_LUCK);
    return score + weakness * (top - score + reach * draw(index));
  });
  return found[luck.indexOf(Math.max(...luck))]?.moves[0];
}

/** Whether the last move has taken something from the side that has the turn. */
function hasLostSomething(line: Line): boolean {
  const { board, turn } = line.position;
  return line.ply > 0 && line.back().position.board[turn].size() > board[turn].size();
}

/** In hundredths of a pawn. Any mate is worth more than all pieces, and a quick one the most. */
function worth(score: Score): number {
  if ('cp' in score) return score.cp;
  return Math.sign(score.mate) * 100 * (1000 - Math.abs(score.mate));
}
