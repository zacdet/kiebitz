import { hash } from 'node:crypto';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { areaByThemes, measuredAreas, type Puzzle } from '../src/exercise/puzzle.ts';
import { belongsTo, exercises } from '../src/practice/exercises.ts';
import type { Row } from './lichess.ts';

/** How many puzzles there are to be in each step of difficulty, if the database has so many. */
export interface Amounts {
  /** Of every exercise. */
  exercise: number;
  /** Of every area. */
  area: number;
}

/** How wide a step is. */
const STEP = 100;

/** Where the step of a rating begins. Few puzzles are easier than the first or harder than the last. */
const stepOf = (rating: number) => Math.max(500, Math.min(2600, Math.floor(rating / STEP) * STEP));

/**
 * Players like it, and so many have tried it that its rating is reliable. Those that end in equality
 * are rarely played, and without them there would be hardly any easy puzzles for defending.
 */
const isGood = ({ popularity, plays, deviation, themes }: Row) =>
  popularity >= 90 && plays >= (themes.includes('equality') ? 200 : 1000) && deviation <= 90;

/** The themes of a puzzle in the app. For the opening, the database has a column instead. */
export function themesOf({ themes, openings }: Pick<Row, 'themes' | 'openings'>): string[] {
  return [...themes.split(' '), ...(openings ? ['openingTags'] : [])];
}

/** What there is to be in every step, in the order in which it is seen to. */
function needsFor(each: Amounts) {
  type Kind = Pick<Puzzle, 'area' | 'themes'>;
  return [
    ...exercises.flatMap((exercise) => [
      // Puzzles from its own area come first. If there are too few, those from others help out.
      {
        count: each.exercise,
        includes: (kind: Kind) => kind.area === exercise.area && belongsTo(exercise, kind),
      },
      { count: each.exercise, includes: (kind: Kind) => belongsTo(exercise, kind) },
    ]),
    ...measuredAreas.map((area) => ({
      count: each.area,
      includes: (kind: Kind) => kind.area === area,
    })),
  ];
}

/**
 * Chooses good puzzles for every exercise and every area, as many in every step from easy to hard.
 * Lots decide which. The lot comes from the id, so the same database always gives the same choice.
 * Puzzles the app has had before are always among them.
 */
export async function choose(
  rows: AsyncIterable<Row> | Iterable<Row>,
  before: ReadonlySet<string>,
  each: Amounts,
): Promise<Row[]> {
  type Candidate = { lot: string; row: Row };
  const needs = needsFor(each).map((need) => ({
    ...need,
    candidates: new Map<number, Candidate[]>(),
  }));
  const chosen = new Map<string, Row>();

  for await (const row of rows) {
    if (before.has(row.id)) chosen.set(row.id, row);
    if (!isGood(row)) continue;
    const step = stepOf(row.rating);
    const lot = hash('sha256', row.id);
    const kind = kindOf(row);
    for (const { count, includes, candidates } of needs) {
      if (!includes(kind)) continue;
      const drawn = candidates.get(step) ?? [];
      candidates.set(step, drawn);
      // More than needed, because some show a position that another one shows as well.
      const enough = 2 * count;
      const last = drawn[enough - 1];
      if (last && lot > last.lot) continue;
      const place = drawn.findIndex((other) => other.lot > lot);
      drawn.splice(place < 0 ? drawn.length : place, 0, { lot, row });
      drawn.splice(enough);
    }
  }

  const gone = [...before].filter((id) => !chosen.has(id));
  if (gone.length > 0) throw new Error(`Not in the database any more: ${gone.join(' ')}`);

  const seen = new Set([...chosen.values()].map(positionToSolve));
  for (const { count, includes, candidates } of needs) {
    // From easy to hard, and not as they came from the database: some positions are in two steps,
    // and only the first of these gets them.
    for (const [step, drawn] of [...candidates].sort(([a], [b]) => a - b)) {
      let there = [...chosen.values()].filter(
        (row) => stepOf(row.rating) === step && includes(kindOf(row)),
      ).length;
      for (const { row } of drawn) {
        if (there >= count) break;
        const position = positionToSolve(row);
        if (seen.has(position)) continue;
        seen.add(position);
        chosen.set(row.id, row);
        there++;
      }
    }
  }
  return [...chosen.values()].sort(fromEasyToHard);
}

function kindOf(row: Row): Pick<Puzzle, 'area' | 'themes'> {
  const themes = themesOf(row);
  return { area: areaByThemes(themes), themes };
}

const fromEasyToHard = (a: Row, b: Row) => a.rating - b.rating || (a.id < b.id ? -1 : 1);

/** What the player gets to see: the pieces, the side to move, castling and en passant. */
function positionToSolve({ fen, moves }: Row): string {
  const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  position.play(parseUci(moves.split(' ')[0]!)!);
  return makeFen(position.toSetup()).split(' ').slice(0, 4).join(' ');
}

/** With fewer puzzles, a pack is not worth a file of its own. */
const SMALLEST = 300;

/**
 * Divides puzzles into packs of one area each. A pack begins at a rating and ends where the next one
 * begins. The first one has all that is easier as well, and the last one all that is harder.
 */
export function inPacks(rows: readonly Row[]) {
  return measuredAreas.flatMap((area) => {
    const packs: { area: typeof area; from: number; rows: Row[] }[] = [];
    for (const row of rows.filter((row) => kindOf(row).area === area).sort(fromEasyToHard)) {
      const last = packs.at(-1);
      const step = stepOf(row.rating);
      const isNew = last && stepOf(last.rows.at(-1)!.rating) !== step;
      if (!last) packs.push({ area, from: 0, rows: [row] });
      else if (isNew && last.rows.length >= SMALLEST) packs.push({ area, from: step, rows: [row] });
      else last.rows.push(row);
    }
    const [before, end] = packs.slice(-2);
    if (end && end.rows.length < SMALLEST) {
      before!.rows.push(...end.rows);
      packs.pop();
    }
    return packs;
  });
}
