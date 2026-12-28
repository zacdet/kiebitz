import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import { writeMove } from '../engine/uci';
import { endOnBoard } from './end';
import type { Beginning, End, Entry } from './entry';
import { endAfter } from './summary';

/** A game against an opponent. It never changes; every step makes a new one with more entries. */
export class Game {
  private constructor(
    readonly entries: readonly Entry[],
    readonly beginning: Beginning,
    /** The moves that count, with the position after the last one on the board. */
    readonly line: Line,
    readonly end?: End,
  ) {}

  static begin(beginning: Omit<Beginning, 'kind'>): Game {
    const start = Chess.fromSetup(parseFen(beginning.start).unwrap()).unwrap();
    const entry: Beginning = { kind: 'beginning', ...beginning };
    return new Game([entry], entry, Line.from(start));
  }

  /** The game that these entries tell. The first one is its beginning. */
  static of([beginning, ...others]: readonly Entry[]): Game {
    return others.reduce<Game>(
      (game, entry) => game.with(entry),
      Game.begin(beginning as Beginning),
    );
  }

  /** Whose turn it is, as long as the game is not over. */
  get turn(): 'player' | 'opponent' | undefined {
    if (this.end) return undefined;
    return this.line.position.turn === this.beginning.player ? 'player' : 'opponent';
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
    return next.end ? next.with(next.end) : next;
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

  /** How many moves came before the last one of the player. Below zero if they have made none. */
  private get beforeLastMove(): number {
    const { ply, position } = this.line;
    return position.turn === this.beginning.player ? ply - 2 : ply - 1;
  }

  private with(entry: Entry): Game {
    const { beginning, line } = this;
    const entries = [...this.entries, entry];
    const end = endAfter(this.end, entry);
    // An entry that does not fit, or that only another version of the app knows, stays all the same.
    if (entry.kind === 'takenBack') {
      return new Game(entries, beginning, line.at(entry.ply).withoutRest(), end);
    }
    if (entry.kind === 'move' && (!end || end.by === 'abandoned')) {
      const next = line.play(parseUci(entry.move) as NormalMove);
      return new Game(entries, beginning, next, endOnBoard(next) ?? end);
    }
    return new Game(entries, beginning, line, end);
  }
}
