import { Chess } from 'chessops/chess';
import { INITIAL_FEN, parseFen } from 'chessops/fen';
import { isNormal, type Color } from 'chessops/types';
import { parseUci } from 'chessops/util';
import {
  flawOfVersion,
  isCount,
  isNumber,
  isRecord,
  isText,
  isTime,
  type Fields,
  type Flaw,
} from '../progress/flaw';

/**
 * One step in what is kept of a game. It never changes once it is there, and whatever else there is
 * to know about the game comes from its entries.
 */
export type Entry = Beginning | Move | TakenBack | End;

/** Everything that has to be known about a game from the start on. */
export interface Beginning {
  kind: 'beginning';
  /** The side that the player has. */
  player: Color;
  /**
   * Whom they play against. The same number may stand for somebody else in another version of the
   * opponents.
   */
  opponent: { number: number; version: number };
  /** The version of the engine that the opponent asks. */
  engine: string;
  /** The position that the game begins with, as a FEN. */
  start: string;
  /** With the same lot, an opponent always plays the same after the same moves. */
  lot: string;
  /** Whether the game stops after a blunder. */
  halts: boolean;
  /**
   * How strong the player is, as a rating. What a blunder is depends on that, so it has to stay the
   * same for old games when the player gets better.
   */
  strength: number;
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
    /** The player wants another game instead. */
    | 'abandoned';
  /** The side that has won. There is none if it is a draw, or if the game was abandoned. */
  winner?: Color;
}

/** An entry the way it is kept. */
export type KeptEntry = Linked & Envelope;

/** The same from the moment it is recorded. The device only comes when it is written. */
export type RecordedEntry = Linked & Omit<Envelope, 'device'>;

/** What an entry tells, and which one it comes after. The beginning comes after none. */
type Linked = Beginning | (Exclude<Entry, Beginning> & Link);

interface Link {
  /**
   * The `shortId` of the last entry of the game that the window knew by then. If two entries name
   * the same one, they come from two places that did not know of each other. Neither the time nor
   * the device can tell that.
   */
  after: string;
}

/** What every entry has, whatever it tells about the game. */
export interface Envelope {
  version: typeof entryVersion;
  id: string;
  /** The id of the game that it belongs to. */
  game: string;
  /** The id of the browser, or of the app on a Mac, where it was recorded. */
  device: string;
  /**
   * When it was recorded, in milliseconds since 1970. This is what puts the entries of a game into
   * their order, so each of them is later than the one before, even if the clock says otherwise.
   */
  time: number;
}

/**
 * The version of entries. It only goes up when older versions of the app would get something wrong.
 * A new kind is no reason for that, because they pass over it.
 */
export const entryVersion = 1;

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
  return flawOfVersion(value.version, entryVersion) ?? (isComplete(value) ? undefined : 'broken');
}

function isComplete({ game, device, time, after, kind, ...fields }: Fields): boolean {
  if (!isText(game) || !isText(device) || !isTime(time) || !isText(kind)) return false;
  if (kind !== 'beginning' && !isText(after)) return false;
  return !Object.hasOwn(says, kind) || says[kind as Entry['kind']](fields);
}

/** Whether an entry of this kind says everything that it has to. */
const says: Record<Entry['kind'], (fields: Fields) => boolean> = {
  beginning: ({ player, opponent, engine, start, lot, halts, strength }) =>
    isColour(player) &&
    isRecord(opponent) &&
    isCount(opponent.number) &&
    opponent.number > 0 &&
    isCount(opponent.version) &&
    isText(engine) &&
    isText(start) &&
    isPosition(start) &&
    isText(lot) &&
    typeof halts === 'boolean' &&
    isNumber(strength),
  move: ({ move, duration }) => isMove(move) && isNumber(duration) && duration >= 0,
  takenBack: ({ ply }) => isCount(ply),
  // Another version of the app may know more ways to end a game.
  end: ({ by, winner }) => isText(by) && (winner === undefined || isColour(winner)),
};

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
