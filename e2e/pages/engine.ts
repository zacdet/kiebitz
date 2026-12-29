// A page for tests only. It hands the engine of the app to them.
import { INITIAL_FEN } from 'chessops/fen';
import { lineOf, writeLook, type Case, type GoodCase } from '../../src/blunder/cases.test-support';
import { isGood } from '../../src/blunder/check';
import { examineWith, longLook } from '../../src/blunder/examine';
import { engine } from '../../src/engine';
import { writeMove } from '../../src/engine/uci';
import { moveOf, opponentWith } from '../../src/game/opponents';
import type { KnownMove } from '../../src/game/test-games.test-support';
import { writeFinding } from '../../src/why/cases.test-support';
import { play, position } from '../../src/why/play.test-support';

/** What the engine finds, written as in `src/why/cases.json`. */
async function search(fen: string, nodes: number) {
  const finding = await engine.search(position(fen), nodes);
  return finding && writeFinding(finding);
}

/** The same for several of the best moves. */
const bestMoves = async (fen: string, count: number, nodes: number) =>
  (await engine.bestMoves(position(fen), count, nodes)).map(writeFinding);

/** What the app finds out about a move, and the look that has decided it. */
async function examine(one: Case) {
  const { checked, look, nodes } = (await examineWith(engine, lineOf(one), one.strength))!;
  const [before, after] = [look.before, look.after].map((found) => found && writeFinding(found));
  return { isBlunder: checked.isBlunder, look: { nodes, before, ...(after && { after }) } };
}

/** Whether a move makes up for a blunder, and the look that has decided it. */
async function judge(one: GoodCase) {
  const move = lineOf(one);
  const look = (await longLook(engine, move))!;
  return { isGood: isGood(move, look, one.strength), look: writeLook(look) };
}

/** What an opponent plays after these moves, and how many milliseconds it thinks about that. */
async function answer({ opponent, lot, before }: KnownMove) {
  const line = play(INITIAL_FEN, before);
  const begin = performance.now();
  const move = await moveOf(opponentWith(opponent), line, lot, engine);
  return { uci: move && writeMove(line.position, move), duration: performance.now() - begin };
}

export type Search = typeof search;
export type BestMoves = typeof bestMoves;
export type Examine = typeof examine;
export type Judge = typeof judge;
export type Answer = typeof answer;

Object.assign(window, { search, bestMoves, examine, judge, answer });
