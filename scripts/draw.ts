/** Draws wrong moves by chance at the puzzles from Lichess that come with the app. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { moveEquals } from 'chessops/util';
import type { Line } from '../src/board/line';
import type { Engine, Score } from '../src/engine/engine';
import { readPack, type Puzzle } from '../src/exercise/puzzle';
import { belongsTo, exercises, type Exercise } from '../src/practice/exercises';
import { play } from '../src/why/play.test-support';
import { choices } from '../src/why/steps';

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

/** Enough to tell a plausible move from a bad one, in no time. */
const GLANCE = 20_000;

const folder = 'content/puzzles';

/** All puzzles from Lichess that come with the app. */
export const supply = (): Puzzle[] =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => readPack(JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'))));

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
        .map((puzzle) => ({ puzzle, place: chance(seed, exercise.key, puzzle.id) }))
        .sort((a, b) => a.place - b.place);
      return { exercise, pile: places.map(({ puzzle }) => puzzle) };
    });
  return Array.from({ length: count }, (_, i) => {
    const { exercise, pile } = piles[i % piles.length]!;
    const plausible = Math.floor(i / piles.length) % 2 === 1;
    for (const puzzle of pile) {
      if (taken.has(puzzle.id)) continue;
      taken.add(puzzle.id);
      const own = Math.floor(chance(seed, 'move', puzzle.id) * (puzzle.moves.length / 2));
      const drawn = { puzzle, exercise, ply: 2 * own + 1, plausible, seed };
      // Sometimes there is only a single legal move.
      if (wrongMoves(drawn).length) return drawn;
    }
    throw new Error(`There are not enough puzzles for ${exercise.key}`);
  });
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
  return wrong[Math.floor(chance(draw.seed, 'wrong', draw.puzzle.id) * wrong.length)]!;
}

/** Every move that is legal there, except for the solution and those that give mate. */
function wrongMoves({ puzzle, ply }: Pick<Draw, 'puzzle' | 'ply'>): Line[] {
  const solution = play(puzzle.fen, puzzle.moves.slice(0, ply + 1).join(' '));
  const before = solution.back();
  return choices(before.position)
    .map(({ from, to, promotion }) => before.play({ from, to, promotion }))
    .filter(
      (line) => !moveEquals(line.lastMove!, solution.lastMove!) && !line.position.isCheckmate(),
    );
}

/** A number from 0 to 1 that only depends on these. */
const chance = (...parts: string[]): number =>
  createHash('sha256').update(parts.join('|')).digest().readUIntBE(0, 6) / 2 ** 48;

const value = (score: Score): number =>
  'cp' in score ? score.cp : Math.sign(score.mate) * 1e6 - score.mate;
