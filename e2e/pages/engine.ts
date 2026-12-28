// A page for tests only. It hands the engine of the app to them.
import { INITIAL_FEN } from 'chessops/fen';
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

/** What an opponent plays after these moves, and how many milliseconds it thinks about that. */
async function answer({ opponent, lot, before }: KnownMove) {
  const line = play(INITIAL_FEN, before);
  const begin = performance.now();
  const move = await moveOf(opponentWith(opponent), line, lot, engine);
  return { uci: move && writeMove(line.position, move), duration: performance.now() - begin };
}

export type Search = typeof search;
export type BestMoves = typeof bestMoves;
export type Answer = typeof answer;

Object.assign(window, { search, bestMoves, answer });
