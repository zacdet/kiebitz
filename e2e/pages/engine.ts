// A page for tests only. It hands the engine of the app to them.
import { makeUci } from 'chessops/util';
import { engine } from '../../src/engine';
import { position } from '../../src/why/play.test-support';

/** What the engine finds, written as in `src/why/cases.json`. */
async function search(fen: string, nodes: number) {
  const finding = await engine.search(position(fen), nodes);
  return finding && { ...finding.score, moves: finding.moves.map(makeUci).join(' ') };
}

export type Search = typeof search;

Object.assign(window, { search });
