import { makeSan } from 'chessops/san';
import type { Role } from 'chessops/types';
import { charToRole } from 'chessops/util';
import type { Line } from '../board/line';
import type analysis from '../i18n/en/analysis';

/** What White and Black play in one turn each. */
export interface FullMove {
  /** As it is written: "3." or, if White's move is not there, "3…" */
  number: string;
  /** Each with how many moves are on the board after it. */
  moves: { ply: number; san: string }[];
}

/**
 * All moves of a line, wherever in it the board is. If somebody has left a game after so many of
 * them, their first move begins a new entry.
 */
export function writeDown(line: Line, parting = Infinity): FullMove[] {
  const written: FullMove[] = [];
  for (let before = line.first(); before !== before.forward(); before = before.forward()) {
    const { position } = before;
    const { ply, lastMove } = before.forward();
    const move = { ply, san: makeSan(position, lastMove!) };
    const isWhite = position.turn === 'white';
    const isSecond = !isWhite && written.length > 0 && before.ply !== parting;
    if (isSecond) written.at(-1)!.moves.push(move);
    else written.push({ number: `${position.fullmoves}${isWhite ? '.' : '…'}`, moves: [move] });
  }
  return written;
}

/** A move on its own. If Black has made it, its number is like "3…". */
export interface Move {
  ply: number;
  san: string;
  number: string;
}

export const oneByOne = (written: readonly FullMove[]): Move[] =>
  written.flatMap(({ number, moves }) =>
    moves.map((move, i) => ({ ...move, number: i ? number.replace('.', '…') : number })),
  );

/** A move like "Nxf7+", in words. */
export function spoken(san: string, t: typeof analysis, names: Record<Role, string>): string {
  const words: Record<string, string> = {
    'O-O': t.castlesShort,
    'O-O-O': t.castlesLong,
    x: t.takes,
    '+': t.check,
    '#': t.mate,
    // Comes before the piece that a pawn becomes.
    '=': '',
  };
  const signs = san.match(/O-O(-O)?|[a-h][1-8]|./g) ?? [];
  return signs
    .map((sign) => words[sign] ?? (/[KQRBN]/.test(sign) ? names[charToRole(sign)!] : sign))
    .filter(Boolean)
    .join(' ');
}
