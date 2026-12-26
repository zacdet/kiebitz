import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import { Line } from '../board/line';

export const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** The line of these moves, like "e2e4 e7e5", with all of them on the board. */
export function play(fen: string, moves: string): Line {
  return moves.split(' ').reduce(
    (line, uci) => {
      const next = line.play(parseUci(uci) as NormalMove);
      if (next === line) throw new Error(`${uci} is against the rules in ${fen}`);
      return next;
    },
    Line.from(position(fen)),
  );
}
