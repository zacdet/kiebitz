import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import text from '../../content/openings/openings.json?raw';
import { Line } from '../board/line';
import { Openings, type OpeningsFile } from './openings';

export const file: OpeningsFile = JSON.parse(text);

/** The names that come with the app. */
export const openings = new Openings(file);

/** A game as people write it down, like "e4 e5 Nf3". */
export const play = (moves: string, start = Line.fromStart()): Line =>
  moves
    .split(' ')
    .filter(Boolean)
    .reduce((line, san) => {
      const move = parseSan(line.position, san) as NormalMove | undefined;
      if (!move) throw new Error(`${san} is not possible`);
      return line.play(move);
    }, start);
