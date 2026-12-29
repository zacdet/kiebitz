import { normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, makeFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { moveEquals } from 'chessops/util';
import { SUSPICIOUS } from '../blunder/examine';
import type { Line } from '../board/line';
import { chance } from '../engine/chance';
import type { Finding, Score } from '../engine/engine';
import { endOnBoard } from '../game/end';
import { accuracyOf } from './accuracy';
import { phasesOf, type Phase, type Phases } from './phases';

/** What the engine has made of a game. All of it follows Lichess, and is as strict with everybody. */
export interface Review {
  phases: Phases;
  /**
   * The winning chances of White after so many half-moves, from 0 to 100, as on the analysis board. As
   * long as the engine has not looked at a position, there are none.
   */
  chances: (number | undefined)[];
  /** How the move counts that has led there, if it counts at all. */
  verdicts: (Verdict | undefined)[];
  /** How many moves of both sides count as what. */
  counters: Record<Color, Record<Verdict, number>>;
  /**
   * How accurate both sides were, from 0 to 100, in the whole game and in every phase. That is open
   * until the engine has looked at all positions. There is nothing to say about a single move, nor
   * about the opening if the game has never got beyond it.
   */
  accuracy: Record<Color, Partial<Record<'game' | Phase, number>>>;
}

/** From the least to the worst. */
export const verdicts = ['inaccuracy', 'mistake', 'blunder'] as const;

export type Verdict = (typeof verdicts)[number];

/** What the engine has found in the position on the board, if it has looked at that. */
export type Found = (line: Line) => Finding | undefined;

/** Lichess takes this for the position with which nearly every game begins. */
const START: Score = { cp: 15 };

/** Whoever is so many hundredths of a pawn ahead hardly needs a mate any more. */
const FAR = 700;
/** That far ahead, nobody needs one. Nor does more than that count for the accuracy. */
const FURTHEST = 1000;

export function review(game: Line, found: Found): Review {
  const lines = Array.from({ length: game.last().ply + 1 }, (_, ply) => game.at(ply));
  const scores = lines.map((line) => scoreOf(line, found));
  const phases = phasesOf(game);
  const verdicts = lines.map((line, ply) => {
    const [before, after] = [scores[ply - 1], scores[ply]];
    if (!before || !after || isFirstChoice(line, found)) return undefined;
    return verdictOn(before, after);
  });
  /** White has moved last where Black is to move. */
  const count = (side: Color, one: Verdict) =>
    lines.filter(({ position }, ply) => verdicts[ply] === one && position.turn !== side).length;
  const countersOf = (side: Color) => ({
    inaccuracy: count(side, 'inaccuracy'),
    mistake: count(side, 'mistake'),
    blunder: count(side, 'blunder'),
  });
  return {
    phases,
    chances: lines.map((line, ply) => chanceIn(line, scores[ply])),
    verdicts,
    counters: { white: countersOf('white'), black: countersOf('black') },
    accuracy: accuracyIn(lines, scores, phases),
  };
}

/** Whether a move looks so wrong that the engine should take a longer look at it. */
export function isSuspicious(move: Line, found: Found): boolean {
  const [before, after] = [move.back(), move].map((line) => scoreOf(line, found));
  if (move.ply === 0 || !before || !after || isFirstChoice(move, found)) return false;
  if ('cp' in before && 'cp' in after) return pointsLost(before, after) >= SUSPICIOUS;
  return !!verdictOn(before, after);
}

/** How good a position is for the side to move, as far as anybody knows. */
function scoreOf(line: Line, found: Found): Score | undefined {
  if (line.ply === 0 && makeFen(line.position.toSetup()) === INITIAL_FEN) return START;
  const score = found(line)?.score;
  if (score) return score;
  const end = endOnBoard(line);
  return end && !end.winner ? { cp: 0 } : undefined;
}

/** What the curve shows. If the game is over and there is no score, whoever has the turn is mated. */
function chanceIn(line: Line, score: Score | undefined): number | undefined {
  if (!score && !endOnBoard(line)) return undefined;
  const own = score ? chance(score) : 0;
  return line.position.turn === 'white' ? own : 100 - own;
}

/** The way it counts for the accuracy: a mate is worth as much as the most that counts. */
function chanceOfWhite(score: Score | undefined, turn: Color): number | undefined {
  if (!score) return undefined;
  const cp = 'cp' in score ? score.cp : score.mate > 0 ? FURTHEST : -FURTHEST;
  const own = chance({ cp: Math.min(FURTHEST, Math.max(-FURTHEST, cp)) });
  return turn === 'white' ? own : 100 - own;
}

/** Whether the engine would have made the last move as well. Castling can be written in two ways. */
function isFirstChoice(line: Line, found: Found): boolean {
  const before = line.back();
  const best = found(before)?.moves[0];
  return !!best && moveEquals(normalizeMove(before.position, best), line.lastMove!);
}

/** How a move counts. It is the turn of the other side after it, so what is good then is bad. */
function verdictOn(before: Score, after: Score): Verdict | undefined {
  if ('cp' in before && 'cp' in after) {
    const lost = pointsLost(before, after);
    if (lost >= 15) return 'blunder';
    if (lost >= 10) return 'mistake';
    return lost >= 5 ? 'inaccuracy' : undefined;
  }
  const [hadMate, isMated] = [before, after].map((score) => 'mate' in score && score.mate > 0);
  if (hadMate && isMated) return 'blunder';
  // The more the game was decided without the mate, the less that matters.
  if (hadMate && 'cp' in after) return withoutMate(-after.cp);
  if (isMated && 'cp' in before) return withoutMate(-before.cp);
  return undefined;
}

/** How many of a hundred winning chances are gone after a move. */
const pointsLost = (before: Score, after: Score): number => chance(before) + chance(after) - 100;

const withoutMate = (ahead: number): Verdict =>
  ahead >= FURTHEST ? 'inaccuracy' : ahead > FAR ? 'mistake' : 'blunder';

function accuracyIn(
  lines: readonly Line[],
  scores: readonly (Score | undefined)[],
  { middlegame, endgame }: Phases,
): Review['accuracy'] {
  const accuracy: Review['accuracy'] = { white: {}, black: {} };
  const known = scores.map((score, ply) => chanceOfWhite(score, lines[ply]!.position.turn));
  // Nobody can do better than to give mate, and at Lichess such a move does not count at all.
  if (lines.at(-1)!.position.isCheckmate() && !scores.at(-1)) known.pop();
  const chances = known.filter((one) => one !== undefined);
  if (chances.length < known.length) return accuracy;
  /** The moves after which there are so many half-moves on the board, and fewer than the last. */
  const add = (part: 'game' | Phase, from: number, to = chances.length) => {
    // Whoever sets up an endgame begins with it, so no move has led there.
    const before = Math.max(0, from - 1);
    const all = accuracyOf(chances.slice(before, to), lines[before]!.position.turn);
    for (const side of ['white', 'black'] as const) {
      if (all[side] !== undefined) accuracy[side][part] = all[side];
    }
  };
  add('game', 1);
  if (middlegame === undefined && endgame === undefined) return accuracy;
  add('opening', 1, middlegame ?? endgame);
  if (middlegame !== undefined) add('middlegame', middlegame, endgame);
  if (endgame !== undefined) add('endgame', endgame);
  return accuracy;
}
