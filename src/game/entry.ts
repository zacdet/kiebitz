import { Chess } from 'chessops/chess';
import { INITIAL_FEN, parseFen } from 'chessops/fen';
import { isNormal, type Color } from 'chessops/types';
import { parseUci } from 'chessops/util';
import type { Score } from '../engine/engine';
import {
  flawOfVersion,
  isCount,
  isDate,
  isNumber,
  isRecord,
  isText,
  isTime,
  type Fields,
  type Flaw,
} from '../progress/flaw';
import type { Cost } from '../why/aftermath';
import type { Lost } from '../why/lost';
import type { Missed } from '../why/reason';

/**
 * One step in what is kept of a game. It never changes once it is there, and whatever else there is
 * to know about the game comes from its entries.
 */
export type Entry = Beginning | Elsewhere | Move | TakenBack | End | Note;

/** What does not change anything on the board. So a version that does not know it can pass over it. */
export type Note = Evaluation | Halt | Hint | Solution | Attempt;

/** Everything that has to be known about a game from the start on. */
export type Beginning = BeginningHere | BeginningElsewhere;

interface AnyBeginning {
  kind: 'beginning';
  /** The side that the player has. */
  player: Color;
  /** The position that the game begins with, as a FEN. */
  start: string;
  /**
   * How strong the player was at the beginning, or when they read the game in: the Elo or, as long
   * as there is none, the rating. What a blunder is depends on that, so it has to stay the same when
   * the player gets better.
   */
  strength: number;
}

/** The beginning of a game against one of the opponents. */
export interface BeginningHere extends AnyBeginning {
  /**
   * Whom they play against. The same number may stand for somebody else in another version of the
   * opponents.
   */
  opponent: { number: number; version: number };
  /** The version of the engine that the opponent asks. */
  engine: string;
  /** With the same lot, an opponent always plays the same after the same moves. */
  lot: string;
  /** Whether the game stops after a blunder. */
  halts: boolean;
  source?: undefined;
}

/**
 * The beginning of a game that was played elsewhere. It only comes after the end, when somebody opens
 * the game and says which side they were. If they do so again for the other side, or on another
 * device, there is another one, and `beginningOf` says which one counts.
 */
export interface BeginningElsewhere extends AnyBeginning {
  source: Source;
  opponent?: undefined;
  halts?: undefined;
}

/** Where a game was played, by whom and when, as far as the file says so. */
export interface Source {
  /** The names of the players, or what they call themselves there. */
  white?: string;
  black?: string;
  /** The day, such as 2026-11-12, or the moment, such as 2026-11-12T18:03:11Z. */
  date?: string;
  /** Mostly the address of the game on a website. */
  site?: string;
}

/**
 * The first entry of a game that was played elsewhere. Its moves and its end come next, the way a
 * file has them. All of that is the same on every device, even the ids and the times, which only say
 * what comes first. Whatever is not the same everywhere is in the beginning.
 */
export interface Elsewhere {
  kind: 'elsewhere';
}

export interface Move {
  kind: 'move';
  /** The way chess programs write it, such as e2e4 or a7a8q. Castling is a move of the king. */
  move: string;
  /** How long it took, in milliseconds. */
  duration: number;
}

export interface TakenBack {
  kind: 'takenBack';
  /** How many moves of both sides are left. */
  ply: number;
}

/** If moves are taken back after it, the game goes on. */
export interface End {
  kind: 'end';
  by:
    | 'checkmate'
    | 'stalemate'
    | 'tooFewPieces'
    | 'repetition'
    | 'fiftyMoves'
    | 'resignation'
    /**
     * Where a game from a file was played: on time, for example, or because both wanted a draw. The
     * app takes over no more than who has won.
     */
    | 'elsewhere'
    /** The player wants another game instead. */
    | 'abandoned';
  /** The side that has won. There is none if it is a draw, or if the game was abandoned. */
  winner?: Color;
}

/**
 * What the engine has found in some positions of the game, such as before and after a move of the
 * player. Which moves were blunders comes from that. It may be recorded long after the move.
 */
export interface Evaluation {
  kind: 'evaluation';
  /** How many positions the engine has looked at for each of them. */
  nodes: number;
  found: Evaluated[];
}

/** How good a position is for the side to move, as the engine says it. */
export type Evaluated = Score & {
  /** As a FEN */
  position: string;
  /** The best move and how it may go on, like "e2e4 e7e5". */
  moves: string;
};

/**
 * The game has stopped after a blunder of the player. If they play something else, that move is
 * taken back after this entry. If they stay with it, it goes on.
 */
export interface Halt {
  kind: 'halt';
  /** The blunder. It is the last move so far, unless the game has gone on in another window. */
  move: string;
  /** What it costs. If the game was over, it is the win. */
  cost: Cost | 'draw';
  /**
   * Why it was wrong, as far as that was certain before the player went on: what it loses, and what
   * they have missed.
   */
  lost?: Lost;
  missed?: Missed;
}

/** The player has asked at a halt which piece has to move. */
export interface Hint {
  kind: 'hint';
}

/** The player has asked at a halt for the best move. */
export interface Solution {
  kind: 'solution';
}

/**
 * The player has looked for a better move than one of their blunders, after it has come up again
 * among their mistakes. It is no result, because it says nothing about their rating.
 */
export interface Attempt {
  kind: 'attempt';
  /** The position before the blunder, as a FEN. The same one may come up in several games. */
  position: string;
  /** The id of the round that it was part of. */
  round: string;
  /** Whether they have found a good move at once, without any help. */
  solved: boolean;
  /** How long they took for the first move, in milliseconds. */
  duration: number;
  /** What that was if it was not good enough, written like in a move. */
  wrongMove?: string;
}

/** An entry the way it is kept. */
export type KeptEntry = Linked & Envelope;

/** The same from the moment it is recorded. The device only comes when it is written. */
export type RecordedEntry = Linked & Omit<Envelope, 'device'>;

/** An attempt at a blunder, together with the game that it is from and when it was. */
export type RecordedAttempt = Extract<RecordedEntry, Attempt>;

/** What an entry tells, and which one it comes after. The first one of a game comes after none. */
type Linked =
  ((Beginning | Elsewhere) & Partial<Link>) | (Exclude<Entry, Beginning | Elsewhere> & Link);

interface Link {
  /**
   * The `shortId` of the last entry of the game that the window knew by then. If two entries name
   * the same one, they come from two places that did not know of each other. Neither the time nor
   * the device can tell that. Only evaluations are left out if there was no room for them at first:
   * what comes next names the entry before them.
   */
  after: string;
}

/** What every entry has, whatever it tells about the game. */
export interface Envelope {
  version: EntryVersion;
  id: string;
  /** The id of the game that it belongs to. */
  game: string;
  /** The id of the browser, or of the app on a Mac, where it was recorded. */
  device: string;
  /**
   * When it was recorded, in milliseconds since 1970. As far as `after` leaves it open, this is what
   * puts the entries of a game into their order. So on one device, each of them is later than the one
   * before, even if the clock says otherwise. What a file says about a game is just counted from 0.
   */
  time: number;
}

/**
 * It only goes up when older versions of the app would get something wrong. A new kind of entry is no
 * reason for that, because they pass over it.
 */
type EntryVersion = 1 | typeof latestVersion;
const latestVersion = 2;

/**
 * The first version that can read an entry. For the one before, a game that begins without an
 * opponent would be damaged. Like this, it passes over the game and keeps it for later.
 *
 * What comes from a file can never change, including its version. Only in games that this version
 * does not read in itself, such as chess variants, may the first entry ever have a higher one. Then
 * the beginning needs it, too. Otherwise this version would pass over the first move instead, see
 * `Game.of`, and show only those of the others that still fit.
 */
export const versionOf = (entry: Entry): EntryVersion =>
  entry.kind === 'elsewhere' || (entry.kind === 'beginning' && entry.source) ? 2 : 1;

/**
 * The beginning of a game that counts, if there is one. A game from a file may have several. The
 * last one says which side the player was, because somebody may have been wrong about that at first.
 * But of all for this side, the first one counts. Otherwise, whoever gets better would find new
 * blunders in old moves, and those that they have solved since would come again.
 */
export function beginningOf<T extends Entry>(
  entries: readonly T[],
): Extract<T, Beginning> | undefined {
  const all = entries.filter((entry): entry is Extract<T, Beginning> => entry.kind === 'beginning');
  const player = all.at(-1)?.player;
  return all.find((beginning) => beginning.player === player);
}

/**
 * So much of an id is enough to find an entry among the others of its game, as long as the ids
 * differ from the start, like those from `newId`.
 */
export const shortId = (id: string): string => id.slice(0, 8);

/**
 * What is wrong with something that should be the entry of a game. Nothing, if it is one, even if it
 * is of a kind that only another version of the app knows.
 */
export function flawOfEntry(value: unknown): Flaw | undefined {
  // Without an id, nobody could keep it, not even for a newer version.
  if (!isRecord(value) || !isText(value.id)) return 'broken';
  return flawOfVersion(value.version, latestVersion) ?? (isComplete(value) ? undefined : 'broken');
}

function isComplete(fields: Fields): boolean {
  const { version, game, device, time, after, kind } = fields;
  if (!isText(game) || !isText(device) || !isTime(time) || !isText(kind)) return false;
  const isFirst = kind === (version === 1 ? 'beginning' : 'elsewhere');
  if (after === undefined ? !isFirst : !isText(after)) return false;
  return !Object.hasOwn(says, kind) || says[kind as Entry['kind']](fields);
}

/** Whether an entry of this kind says everything that it has to. */
const says: Record<Entry['kind'], (fields: Fields) => boolean> = {
  beginning: ({ player, start, strength, version, ...others }) =>
    isColour(player) &&
    isText(start) &&
    isPosition(start) &&
    isNumber(strength) &&
    (version === 1 ? isAgainstOpponent(others) : isSource(others.source)),
  elsewhere: () => true,
  move: ({ move, duration }) => isMove(move) && isNumber(duration) && duration >= 0,
  takenBack: ({ ply }) => isCount(ply),
  // Another version of the app may know more ways to end a game.
  end: ({ by, winner }) => isText(by) && (winner === undefined || isColour(winner)),
  evaluation: ({ nodes, found }) =>
    isCount(nodes) && Array.isArray(found) && found.every(isEvaluated),
  // Another version may know more that a move can cost, and more reasons.
  halt: ({ move, cost, lost, missed }) =>
    isMove(move) && isText(cost) && [lost, missed].every((why) => !why || isRecord(why)),
  hint: () => true,
  solution: () => true,
  attempt: ({ position, round, solved, duration, wrongMove }) =>
    isText(position) &&
    isPosition(position) &&
    isText(round) &&
    typeof solved === 'boolean' &&
    isNumber(duration) &&
    duration >= 0 &&
    (wrongMove === undefined || isMove(wrongMove)),
};

const isAgainstOpponent = ({ opponent, engine, lot, halts }: Fields): boolean =>
  isRecord(opponent) &&
  isCount(opponent.number) &&
  opponent.number > 0 &&
  isCount(opponent.version) &&
  isText(engine) &&
  isText(lot) &&
  typeof halts === 'boolean';

const isSource = (value: unknown): boolean =>
  isRecord(value) &&
  [value.white, value.black, value.site].every((text) => text === undefined || isText(text)) &&
  (value.date === undefined || isDate(value.date));

const isEvaluated = (value: unknown): boolean =>
  isRecord(value) &&
  isText(value.position) &&
  (isNumber(value.cp) || isNumber(value.mate)) &&
  isText(value.moves) &&
  someMoves.test(value.moves);

/**
 * Like "e2e4 e7e5". There are more moves in the evaluations than in all games. To take them apart
 * when the app reads in many games would take a lot of memory.
 */
const someMoves = /^[a-h][1-8][a-h][1-8][nbrq]?( [a-h][1-8][a-h][1-8][nbrq]?)*$/;

const isColour = (value: unknown): value is Color => value === 'white' || value === 'black';

/**
 * Nearly every game starts with the usual position. To work it out again for each of them would
 * take most of the memory that a list of all games needs.
 */
const isPosition = (fen: string): boolean =>
  fen === INITIAL_FEN || parseFen(fen).chain((setup) => Chess.fromSetup(setup)).isOk;

function isMove(value: unknown): boolean {
  const move = isText(value) ? parseUci(value) : undefined;
  return !!move && isNormal(move);
}
