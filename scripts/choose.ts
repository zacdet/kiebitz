import { hash } from 'node:crypto';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { area } from '../src/exercise/puzzle.ts';
import type { Row } from './lichess.ts';

export const areas = ['tactics', 'calculation', 'endgame'] as const;

/** Where each step of difficulty begins. All are equally wide. */
export const steps = [600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400];
const WIDTH = 200;

/** Players like it, and so many have tried it that its rating is reliable. */
const isGood = ({ popularity, plays, deviation }: Row) =>
  popularity >= 90 && plays >= 1000 && deviation <= 90;

/**
 * Chooses as many good puzzles from every step of every area, from easy to hard. Lots decide which.
 * The lot comes from the id, so the same database always gives the same choice.
 */
export async function choose(rows: AsyncIterable<Row> | Iterable<Row>, each: number) {
  type Drawn = { lot: string; row: Row };
  const groups = new Map<string, Drawn[]>();
  for (const name of areas) for (const step of steps) groups.set(`${name} ${step}`, []);
  // More than needed, because some show a position that another one shows as well.
  const enough = 2 * each;

  for await (const row of rows) {
    const step = Math.floor(row.rating / WIDTH) * WIDTH;
    const group = isGood(row) && groups.get(`${area({ themes: row.themes.split(' ') })} ${step}`);
    if (!group) continue;
    const lot = hash('sha256', row.id);
    if (group.length === enough && lot > group.at(-1)!.lot) continue;
    group.push({ lot, row });
    group.sort((a, b) => (a.lot < b.lot ? -1 : 1));
    group.splice(enough);
  }

  const seen = new Set<string>();
  const chosen: Row[] = [];
  for (const [name, group] of groups) {
    const fresh = group.filter(({ row }) => {
      const position = positionToSolve(row);
      return !seen.has(position) && seen.add(position);
    });
    if (fresh.length < each) throw new Error(`Only ${fresh.length} good puzzles for ${name}`);
    chosen.push(...fresh.slice(0, each).map(({ row }) => row));
  }
  return chosen.sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1));
}

/** What the player gets to see: the pieces, the side to move, castling and en passant. */
function positionToSolve({ fen, moves }: Row): string {
  const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  position.play(parseUci(moves.split(' ')[0]!)!);
  return makeFen(position.toSetup()).split(' ').slice(0, 4).join(' ');
}
