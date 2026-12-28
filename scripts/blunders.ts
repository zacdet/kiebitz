/** Finds out how often the app halts for good reason, and how often it should have. */
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { check } from '../src/blunder/check';
import { examineWith } from '../src/blunder/examine';
import type { ComparingEngine, Score } from '../src/engine/engine';
import { endOnBoard } from '../src/game/end';
import type { Look } from '../src/why/game';
import { lineOf, type DrawnMove } from './draw';

/** What there is to say about a move that was drawn. */
export interface Row {
  /** At Lichess, this is the address of the position after it. */
  id: string;
  /** How strong the player is, and the group that they belong to. */
  elo: number;
  strength: number;
  /** The position before it. */
  fen: string;
  move: string;
  /** Whether the app would halt, and why: the points it costs, and the scores before and after. */
  halts: boolean;
  points: number;
  scores: Score[];
  /** The same from ten times as many positions. */
  again: { points: number; scores: Score[] };
}

type Asked = Pick<ComparingEngine, 'bestMoves'>;

/** Checks a move the way the app does, and has the engine look again for ten times as long. */
export async function judge(drawn: DrawnMove, engine: Asked): Promise<Row> {
  const { game, ply, strength } = drawn;
  const move = lineOf(drawn);
  const elo = game.elo[ply % 2 ? 'black' : 'white'];
  const examined = await examineWith(engine, move, elo);
  if (!examined) throw new Error('The engine does not work');
  const { checked, look, nodes } = examined;
  const find = async (line = move) => (await engine.bestMoves(line, 1, 10 * nodes))[0]!;
  const again: Look = {
    before: await find(move.back()),
    ...(!endOnBoard(move) && { after: await find() }),
  };
  return {
    id: `${game.id}#${ply + 1}`,
    elo,
    strength,
    fen: makeFen(move.back().position.toSetup()),
    move: makeUci(move.lastMove!),
    halts: checked.isBlunder,
    points: rounded(checked.points),
    scores: scoresOf(look),
    again: { points: rounded(check(move, again, elo).points), scores: scoresOf(again) },
  };
}

const scoresOf = ({ before, after }: Look): Score[] =>
  [before, after].flatMap((finding) => (finding ? [finding.score] : []));

const rounded = (points: number): number => Math.round(10 * points) / 10;

/** Below so many points, there was no ground for a halt. */
const GROUND = 10;

/** From so many points on, a blunder is a grave one, and the app must not miss it. */
const GRAVE = 30;

/** How often it went right, and how often wrong. Only the longer look can tell. */
export function tally(rows: Row[]) {
  const halts = rows.filter((row) => row.halts);
  const grave = rows.filter(({ again }) => again.points >= GRAVE);
  return {
    moves: rows.length,
    halts: halts.length,
    unfounded: halts.filter(({ again }) => again.points < GROUND).length,
    grave: grave.length,
    missed: grave.filter((row) => !row.halts).length,
  };
}

/** How many of each there have to be at least, so that the shares say something. */
export interface Wanted {
  moves: number;
  halts: number;
  grave: number;
}

export function isEnough(rows: Row[], wanted: Wanted): boolean {
  const { moves, halts, grave } = tally(rows);
  return moves >= wanted.moves && halts >= wanted.halts && grave >= wanted.grave;
}
