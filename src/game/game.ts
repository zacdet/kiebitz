import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import { writeMove } from '../engine/uci';
import { endOnBoard } from './end';
import type { Beginning, BeginningHere, End, Entry, Halt, Note } from './entry';
import { endAfter } from './summary';

/** A move of the player. They may have taken it back later. */
export interface OwnMove {
  /** The game up to it. */
  line: Line;
  /** Which of the entries of the game it is, counted from 0. */
  at: number;
  /** What the game has said about it, if it has stopped there. */
  halt?: Halt;
}

/** A game of the player. It never changes; every step makes a new one with more entries. */
export class Game {
  private constructor(
    readonly entries: readonly Entry[],
    readonly beginning: Beginning,
    /** The moves that count, with the position after the last one on the board. */
    readonly line: Line,
    /** All moves of the player, also those that do not count any more. */
    readonly own: readonly OwnMove[],
    /** How it has ended. After a draw on the board, `isOver` says whether that is certain. */
    readonly end?: End,
  ) {}

  /** A new game against one of the opponents. */
  static begin(beginning: Omit<BeginningHere, 'kind'>): Game {
    return Game.from({ kind: 'beginning', ...beginning });
  }

  /** The game that these entries tell. The first one is its beginning, and the last beginning counts. */
  static of(entries: readonly Entry[]): Game {
    const beginning = entries.findLast(({ kind }) => kind === 'beginning') as Beginning;
    return entries.slice(1).reduce((game, entry) => game.with(entry), Game.from(beginning));
  }

  private static from(beginning: Beginning): Game {
    const start = Chess.fromSetup(parseFen(beginning.start).unwrap()).unwrap();
    return new Game([beginning], beginning, Line.from(start), []);
  }

  /** Whose turn it is, as long as the game is not over. */
  get turn(): 'player' | 'opponent' | undefined {
    if (this.end) return undefined;
    return this.line.position.turn === this.beginning.player ? 'player' : 'opponent';
  }

  /** Whether it has ended, and does not stop there. */
  get isOver(): boolean {
    return !!this.end && !this.mayHalt;
  }

  /**
   * Whether the last move is one that the game could stop at. Nobody regrets a win, and once the end
   * is among the entries, that is decided.
   */
  get mayHalt(): boolean {
    const { beginning, end, isEndKept, line, own } = this;
    return !!beginning.halts && line === own.at(-1)?.line && !end?.winner && !isEndKept;
  }

  /** Whether the player has made a move that they could take back. */
  get canTakeBack(): boolean {
    return this.beforeLastMove >= 0;
  }

  /** Whoever has the turn makes this move. It has taken so many milliseconds. */
  play(move: NormalMove, duration: number): Game {
    const { position } = this.line;
    if (this.end || !position.isLegal(move)) return this;
    const next = this.with({ kind: 'move', move: writeMove(position, move), duration });
    return next.mayHalt ? next : next.finish();
  }

  /** The game does not stop at the last move. If that has ended it, the end becomes an entry. */
  finish(): Game {
    const { end, isEndKept } = this;
    return end && !isEndKept ? this.with(end) : this;
  }

  /** The player takes back their last move, and with it whatever the opponent has played since. */
  takeBack(): Game {
    return this.canTakeBack ? this.with({ kind: 'takenBack', ply: this.beforeLastMove }) : this;
  }

  /** The player gives up. */
  resign(): Game {
    if (this.end) return this;
    return this.with({
      kind: 'end',
      by: 'resignation',
      winner: opposite(this.beginning.player),
    });
  }

  /** There is something to keep about the game that changes nothing on the board. */
  note(note: Note): Game {
    return this.with(note);
  }

  /** Whether the end is among the entries. */
  private get isEndKept(): boolean {
    return !!this.entries.reduce(endAfter, undefined);
  }

  /** How many moves came before the last one of the player. Below zero if they have made none. */
  private get beforeLastMove(): number {
    const { ply, position } = this.line;
    return position.turn === this.beginning.player ? ply - 2 : ply - 1;
  }

  private with(entry: Entry): Game {
    const { beginning, line, own } = this;
    const entries = [...this.entries, entry];
    const end = endAfter(this.end, entry);
    if (entry.kind === 'takenBack') {
      return new Game(entries, beginning, line.at(entry.ply).withoutRest(), own, end);
    }
    if (entry.kind === 'move' && (!end || end.by === 'abandoned')) {
      const next = line.play(parseUci(entry.move) as NormalMove);
      // In two windows at once, the opponent may have answered the same move. The second answer comes
      // when it is the turn of the player.
      const isOwn = line.position.turn === beginning.player && next !== line;
      const all = isOwn ? [...own, { line: next, at: this.entries.length }] : own;
      // Elsewhere, a game may go on after a draw that nobody has claimed.
      const ended = beginning.source ? undefined : endOnBoard(next);
      return new Game(entries, beginning, next, all, ended ?? end);
    }
    if (entry.kind === 'halt') {
      // Two windows may stop at the same move. If the game goes on in one of them before the other
      // has found the reason, that still belongs to this move.
      const halted = own.findLast(
        ({ line }) => writeMove(line.back().position, line.lastMove!) === entry.move,
      );
      const all = own.map((one) =>
        one === halted ? { ...one, halt: { ...one.halt, ...entry } } : one,
      );
      return new Game(entries, beginning, line, all, end);
    }
    // An entry that does not fit, or that only another version of the app knows, stays all the same.
    return new Game(entries, beginning, line, own, end);
  }
}
