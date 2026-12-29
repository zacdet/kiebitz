import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseOutcome, parsePgn } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { SquareSet } from 'chessops/squareSet';
import type { NormalMove } from 'chessops/types';
import { opposite } from 'chessops/util';
import { flawOf } from '../analysis/flaw';
import { ending } from '../analysis/wording';
import { writeMove } from '../engine/uci';
import { isDate } from '../progress/flaw';
import type { End, Source } from './entry';

/** A game the way a file tells it, or why nobody can look at it here. */
export type FileGame = ReadableGame | UnreadableGame;

interface AnyGame {
  source: Source;
  /** 1-0, 0-1 or 1/2-1/2, or * if it has no result. */
  result: string;
}

/** How a game went. */
interface Course {
  /** The position that it begins with, as a FEN. */
  start: string;
  /** Written like in the entries of a game. */
  moves: string[];
  end: Omit<End, 'kind'>;
}

export interface ReadableGame extends AnyGame, Course {
  failed?: undefined;
}

export interface UnreadableGame extends AnyGame {
  failed: FileFlaw;
}

/** What is wrong with a game in a file. */
export type FileFlaw =
  /** It has other rules than the usual ones. */
  | { kind: 'variant' }
  /** It begins with a position that cannot come up in a game. */
  | { kind: 'start' }
  /** The file breaks off before the game is over. */
  | { kind: 'cutOff' }
  /** A move is against the rules. The number is the one that players write before it. */
  | { kind: 'move'; number: number };

/** Reads a game from what a file says about it, which is written as PGN. */
export function readGame(text: string): FileGame {
  // For chessops, a blank line would be the end of the game.
  const [game] = parsePgn(text.replace(/\n\s*\n/g, '\n'));
  const { headers, moves } = game!;
  const result = headers.get('Result')!;
  const named = { source: sourceIn(headers), result };
  const start = startIn(headers);
  if (!(start instanceof Chess)) return { ...named, failed: start };
  if (!WHOLE.test(text)) return { ...named, failed: { kind: 'cutOff' } };
  const sans = [...moves.mainline()].map(({ san }) => san);
  return { ...named, ...courseOf(start, sans, result) };
}

/** After the last move, every file repeats the result. It stands in the headers as well. */
const WHOLE = /\n(?!\[\w).*(1-0|0-1|1\/2-1\/2|\*)\s*$/;

/** What websites call the usual chess. The rules are the same from a position of its own. */
const USUAL = /^(standard|chess|from position)$/i;

/** The position that a game begins with. */
function startIn(headers: Map<string, string>): Chess | FileFlaw {
  if (!USUAL.test(headers.get('Variant') ?? 'chess')) return { kind: 'variant' };
  const fen = headers.get('FEN');
  if (!fen) return Chess.default();
  const position = parseFen(fen)
    .chain((setup) => Chess.fromSetup(setup))
    .unwrap(
      (position) => position,
      () => undefined,
    );
  // The engine must never get to see one that cannot come up.
  if (!position || flawOf(position)) return { kind: 'start' };
  return castlesAsUsual(position) ? position : { kind: 'variant' };
}

/** Whether every king that may still castle stands where it does in the usual chess, and its rook too. */
const castlesAsUsual = ({ castles, board }: Chess): boolean =>
  [...castles.castlingRights].every(
    (rook) =>
      SquareSet.corners().has(rook) &&
      board.kingOf(rook < 8 ? 'white' : 'black') === (rook < 8 ? 4 : 60),
  );

/** The moves from this position on, the way chess players write them, such as Nf3. */
function courseOf(
  position: Chess,
  sans: readonly string[],
  result: string,
): Course | { failed: FileFlaw } {
  const start = makeFen(position.toSetup());
  const moves: string[] = [];
  for (const san of sans) {
    // Some people play on, but the engine has nothing to say about that.
    if (position.isInsufficientMaterial()) break;
    const move = parseSan(position, san) as NormalMove | undefined;
    if (!move) return { failed: { kind: 'move', number: position.fullmoves } };
    moves.push(writeMove(position, move));
    position.play(move);
  }
  return { start, moves, end: endOf(position, result) };
}

function sourceIn(headers: Map<string, string>): Source {
  // Files write a question mark where nobody knows something.
  const known = (name: string) => headers.get(name)?.replaceAll('?', '').trim() || undefined;
  const white = known('White');
  const black = known('Black');
  const date = dateIn(headers);
  const site = known('Link') ?? known('Site');
  return {
    ...(white && { white }),
    ...(black && { black }),
    ...(date && { date }),
    ...(site && { site }),
  };
}

/** When the game was played, as exactly as the file says it. */
function dateIn(headers: Map<string, string>): string | undefined {
  const day = (name: string) => headers.get(name)?.replaceAll('.', '-');
  const all = [`${day('UTCDate')}T${headers.get('UTCTime')}Z`, day('Date'), day('UTCDate')];
  return all.find(isDate);
}

/** How a game has ended with this position and this result. */
function endOf(position: Chess, result: string): Omit<End, 'kind'> {
  const by = ending(position);
  if (by === 'checkmate') return { by, winner: opposite(position.turn) };
  if (by) return { by };
  const outcome = parseOutcome(result);
  if (!outcome) return { by: 'abandoned' };
  const { winner } = outcome;
  return { by: 'elsewhere', ...(winner && { winner }) };
}
