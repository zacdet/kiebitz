import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeOutcome, parseOutcome } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { SquareSet } from 'chessops/squareSet';
import type { NormalMove } from 'chessops/types';
import { opposite } from 'chessops/util';
import { possiblePosition } from '../analysis/flaw';
import { ending } from '../analysis/wording';
import { writeMove } from '../engine/uci';
import { isDate } from '../progress/flaw';
import type { End, Source } from './entry';

/** A game the way a file tells it, or why nobody can look at it here. */
export type FileGame = ReadableGame | UnreadableGame;

/** The same before anybody has tried out its moves. */
interface WrittenGame extends AnyGame {
  start: Chess;
  /** The way chess players write them, such as Nf3 */
  sans: string[];
  failed?: undefined;
}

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
  const game = takeApart(text);
  if (game.failed) return game;
  const { source, result, start, sans } = game;
  return { source, result, ...courseOf(start, sans, result) };
}

/**
 * The same without trying out any of the moves. That is all that a list needs, and it leaves much
 * less behind in memory for the browser to clear away.
 */
export function takeApart(text: string): WrittenGame | UnreadableGame {
  const [, head, body] = /^((?:\s*\[(?!%).*)*)([^]*)/.exec(text)!;
  const tags = new Map(
    [...head!.matchAll(TAG)].map(([, name, value]) => [name!, value!.replace(/\\(["\\])/g, '$1')]),
  );
  const played = playedIn(body!);
  const result = makeOutcome(parseOutcome(played?.result) ?? parseOutcome(tags.get('Result')));
  const named = { source: sourceIn(tags), result };
  const start = startIn(tags);
  if (!(start instanceof Chess)) return { ...named, failed: start };
  if (!played) return { ...named, failed: { kind: 'cutOff' } };
  return { ...named, start, sans: played.sans };
}

/** What stands above the moves, such as [White "MadeUpPawn"]. The last quote in the line ends it. */
const TAG = /\[(\w+)\s+"((?:[^"\\\r\n]|\\.|"(?![ \t]*(?:\]|$)))*)"/gm;

/**
 * The moves of a game, the way chess players write them, such as Nf3, and the result, which every
 * file repeats after the last one. If it is not there, the file breaks off before that.
 *
 * chessops could read all of this as well. But it passes over what it does not know, and then a game
 * with a damaged move would just be shorter, and nobody would hear about it.
 */
function playedIn(body: string): { sans: string[]; result: string } | undefined {
  const sans: string[] = [];
  /** How many brackets are open. Between them are moves that somebody has only thought about. */
  let depth = 0;
  for (const [, word] of body.matchAll(WORD)) {
    if (word === '(') depth++;
    if (word === ')') depth--;
    if (!word || depth > 0) continue;
    if (word === '*' || parseOutcome(word)) return { sans, result: word };
    // Its number may stand right before it, and what somebody thinks of it right after it.
    const san = word.replace(/^\d*\.+|[+#!?]+$/g, '');
    if (MOVE.test(san)) sans.push(san.replace(/[0o]/g, 'O'));
  }
  return undefined;
}

/** A comment, a number that stands for one, or whatever else there is between two spaces. */
const WORD = /\{[^}]*\}?|;.*|^%.*|\$\d+|([()]|[^\s(){};[$]+)/gm;

/** This is meant to be a move, unlike numbers and signs such as += or N, which is for a new idea. */
const MOVE = /[a-z].*\d|^[o0]-[o0]|^--/i;

/** What websites call the usual chess. The rules are the same from a position of its own. */
const USUAL = /^(standard|chess|from position)$/i;

/** The position that a game begins with. */
function startIn(tags: Map<string, string>): Chess | FileFlaw {
  if (!USUAL.test(tags.get('Variant') ?? 'chess')) return { kind: 'variant' };
  const fen = tags.get('FEN');
  if (!fen) return Chess.default();
  const position = possiblePosition(fen);
  if (!position) return { kind: 'start' };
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

function sourceIn(tags: Map<string, string>): Source {
  // Files write a question mark or a dash where nobody knows something.
  const known = (name: string) =>
    tags
      .get(name)
      ?.replace(/^[?.\-\s]+$/, '')
      .trim() || undefined;
  const white = known('White');
  const black = known('Black');
  const date = dateIn(tags);
  const site = known('Link') ?? known('Site');
  return {
    ...(white && { white }),
    ...(black && { black }),
    ...(date && { date }),
    ...(site && { site }),
  };
}

/** When the game was played, as exactly as the file says it. */
function dateIn(tags: Map<string, string>): string | undefined {
  const day = (name: string) => tags.get(name)?.replaceAll('.', '-');
  const all = [`${day('UTCDate')}T${tags.get('UTCTime')}Z`, day('Date'), day('UTCDate')];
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
