/** Draws wrong moves by chance, and blunders from games. */
import { createHash } from 'node:crypto';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { moveEquals } from 'chessops/util';
import { Line } from '../src/board/line';
import type { Engine, Score } from '../src/engine/engine';
import type { Puzzle } from '../src/exercise/puzzle';
import { belongsTo, exercises, type Exercise } from '../src/practice/exercises';
import { play } from '../src/why/play.test-support';
import { choices } from '../src/why/steps';
import { blundersIn, type Game } from './games';

/** Where somebody goes wrong. Which move they play is only decided with the engine. */
export interface Draw {
  puzzle: Puzzle;
  /** What it was drawn for. The puzzle may belong to other exercises as well. */
  exercise: Exercise;
  /** How many moves of the puzzle come before the wrong one. */
  ply: number;
  /** Whether it has to be a move that one could think of, or just any. */
  plausible: boolean;
  seed: string;
}

/** A move that somebody has made in a game. */
export interface DrawnMove {
  game: Game;
  /** How many moves come before it. */
  ply: number;
  /** How strong the player is: one of `STRENGTHS`. */
  strength: number;
}

/** The Elo at which each group of players begins. */
export const STRENGTHS = [0, 1200, 1800] as const;

/** What a pawn may become. */
const promotions = ['queen', 'rook', 'bishop', 'knight'] as const;

/** Enough to tell a plausible move from a bad one, in no time. */
const GLANCE = 20_000;

/**
 * Takes a puzzle for each exercise in turn, except those on strategy, and never one that was used
 * before. The same seed always draws the same.
 */
export function draw(
  puzzles: Puzzle[],
  seed: string,
  count: number,
  used: ReadonlySet<string> = new Set(),
): Draw[] {
  const taken = new Set(used);
  const piles = exercises
    .filter(({ area }) => area !== 'strategy')
    .map((exercise) => {
      const places = puzzles
        .filter((puzzle) => belongsTo(exercise, puzzle))
        .map((puzzle) => ({ puzzle, place: lot(seed, exercise.key, puzzle.id) }))
        .sort((a, b) => a.place - b.place);
      return { exercise, pile: places.map(({ puzzle }) => puzzle) };
    });
  return Array.from({ length: count }, (_, i) => {
    const { exercise, pile } = piles[i % piles.length]!;
    const plausible = Math.floor(i / piles.length) % 2 === 1;
    for (const puzzle of pile) {
      if (taken.has(puzzle.id)) continue;
      taken.add(puzzle.id);
      const own = Math.floor(lot(seed, 'move', puzzle.id) * (puzzle.moves.length / 2));
      const drawn = { puzzle, exercise, ply: 2 * own + 1, plausible, seed };
      // Sometimes there is only a single legal move.
      if (wrongMoves(drawn).length) return drawn;
    }
    throw new Error(`There are not enough puzzles for ${exercise.key}`);
  });
}

/**
 * Takes a blunder from each group of players in turn, one from a game at most, and never from a game
 * that was used before. From the same games, the same seed always draws the same.
 */
export const drawBlunders = (
  games: Game[],
  seed: string,
  count: number,
  used: ReadonlySet<string> = new Set(),
): DrawnMove[] =>
  takeInTurn(count, used, (strength) =>
    games.flatMap((game) => {
      const own = blundersIn(game).filter((ply) => strengthAt(game, ply) === strength);
      if (!own.length) return [];
      const ply = own[Math.floor(lot(seed, 'blunder', game.id) * own.length)]!;
      return [{ game, ply, strength, place: lot(seed, `${strength}`, game.id) }];
    }),
  );

/** The same for any move, good or bad. All moves of all games have the same chance. */
export const drawMoves = (
  games: Game[],
  seed: string,
  count: number,
  used: ReadonlySet<string> = new Set(),
): DrawnMove[] =>
  takeInTurn(count, used, (strength) =>
    games.flatMap((game) =>
      game.moves.flatMap((_, ply) => {
        if (strengthAt(game, ply) !== strength) return [];
        return [{ game, ply, strength, place: lot(seed, 'move', game.id, `${ply}`) }];
      }),
    ),
  );

/** Every group has its moves in the order of their places, and takes the first from a new game. */
function takeInTurn(
  count: number,
  used: ReadonlySet<string>,
  movesOf: (strength: number) => (DrawnMove & { place: number })[],
): DrawnMove[] {
  const taken = new Set(used);
  const piles = STRENGTHS.map((strength) => movesOf(strength).sort((a, b) => a.place - b.place));
  return Array.from({ length: count }, (_, i) => {
    const drawn = piles[i % piles.length]!.find(({ game }) => !taken.has(game.id));
    if (!drawn) throw new Error('There are not enough games');
    taken.add(drawn.game.id);
    return drawn;
  });
}

/** The Elo of the player who moves after so many moves. */
export const eloAt = ({ elo }: Game, ply: number): number => elo[ply % 2 ? 'black' : 'white'];

/** The group that they belong to. */
export const strengthAt = (game: Game, ply: number): number =>
  STRENGTHS.findLast((from) => eloAt(game, ply) >= from)!;

/** The game up to that move. */
export const lineOf = ({ game, ply }: DrawnMove): Line =>
  game.moves
    .slice(0, ply + 1)
    .reduce(
      (line, { san }) => line.play(parseSan(line.position, san) as NormalMove),
      Line.fromStart(),
    );

/**
 * The puzzles and games that must not be drawn any more, from a list with one in each line. Behind
 * it stands the seed that has drawn it, if any. For that seed they do not count, so that it always
 * draws the same.
 */
export function usedBefore(list: string, seed: string): Set<string> {
  const lines = list.split('\n').filter((line) => line && !line.startsWith('#'));
  const entries = lines.map((line) => line.split(' '));
  return new Set(entries.filter(([, drawnBy]) => drawnBy !== seed).map(([id]) => id!));
}

/** The list with the puzzles or games that a seed has drawn. */
export function addDrawn(list: string, seed: string, ids: string[]): string {
  const known = new Set(list.split('\n'));
  const lines = ids.map((id) => `${id} ${seed}`);
  return (
    list +
    lines
      .filter((line) => !known.has(line))
      .map((line) => `${line}\n`)
      .join('')
  );
}

/** The game up to the wrong move that somebody plays there. */
export async function wrongMoveFor(draw: Draw, engine: Engine): Promise<Line> {
  let wrong = wrongMoves(draw);
  if (draw.plausible) {
    const rated: { line: Line; value: number }[] = [];
    for (const line of wrong) {
      const finding = await engine.search(line.position, GLANCE);
      rated.push({ line, value: finding ? value(finding.score) : 0 });
    }
    // It is the opponent's turn, so what is good for them is bad for the player.
    wrong = rated
      .sort((a, b) => a.value - b.value)
      .slice(0, 5)
      .map(({ line }) => line);
  }
  return wrong[Math.floor(lot(draw.seed, 'wrong', draw.puzzle.id) * wrong.length)]!;
}

/** Every move that is legal there, except for the solution and those that give mate. */
function wrongMoves({ puzzle, ply }: Pick<Draw, 'puzzle' | 'ply'>): Line[] {
  const solution = play(puzzle.fen, puzzle.moves.slice(0, ply + 1).join(' '));
  return withEveryMove(solution.back()).filter(
    (line) => !moveEquals(line.lastMove!, solution.lastMove!) && !line.position.isCheckmate(),
  );
}

/** The line with one more move, for every move that is legal there. */
export const withEveryMove = (line: Line): Line[] =>
  choices(line.position).flatMap(({ from, to, promotion }) =>
    (promotion ? promotions : [undefined]).map((piece) =>
      line.play({ from, to, promotion: piece }),
    ),
  );

/**
 * Draws a lot: a number from 0 up to 1 that looks random, but only depends on these. The app draws
 * its own in another way. That one may change, but a seed must go on drawing the same moves.
 */
const lot = (...parts: string[]): number =>
  createHash('sha256').update(parts.join('|')).digest().readUIntBE(0, 6) / 2 ** 48;

const value = (score: Score): number =>
  'cp' in score ? score.cp : Math.sign(score.mate) * 1e6 - score.mate;
