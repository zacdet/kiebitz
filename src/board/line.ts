import { Chess, normalizeMove } from 'chessops/chess';
import type { NormalMove } from 'chessops/types';
import { moveEquals } from 'chessops/util';

/** A line of moves and the point in it that is on the board. Lines never change; every step makes a new one. */
export class Line {
  private constructor(
    private readonly positions: readonly Chess[],
    private readonly moves: readonly NormalMove[],
    /** How many of the moves are on the board. */
    readonly ply: number,
  ) {}

  static fromStart(): Line {
    return Line.from(Chess.default());
  }

  static from(position: Chess): Line {
    return new Line([position.clone()], [], 0);
  }

  /** The position on the board. It belongs to the line: clone it before playing on it. */
  get position(): Chess {
    return this.positions[this.ply]!;
  }

  /** The move that led to the position on the board. In castling the king goes onto the rook. */
  get lastMove(): NormalMove | undefined {
    return this.moves[this.ply - 1];
  }

  /** The moves that come after the point on the board. */
  get rest(): readonly NormalMove[] {
    return this.moves.slice(this.ply);
  }

  /**
   * The line with this move played. The move that comes next anyway is a step forward, any other
   * replaces the rest of the line. A move against the rules changes nothing.
   */
  play(move: NormalMove): Line {
    if (!this.position.isLegal(move)) return this;
    // Castling can be entered in two ways. Stored in one, it can be compared.
    const played = normalizeMove(this.position, move) as NormalMove;
    const upcoming = this.moves[this.ply];
    if (upcoming && moveEquals(upcoming, played)) return this.forward();
    const next = this.position.clone();
    next.play(played);
    return new Line(
      [...this.positions.slice(0, this.ply + 1), next],
      [...this.moves.slice(0, this.ply), played],
      this.ply + 1,
    );
  }

  /**
   * The line with these moves played, but with the same point on the board as before. As far as they
   * come next anyway, nothing changes.
   */
  followedBy(moves: readonly NormalMove[]): Line {
    return moves.reduce<Line>((line, move) => line.play(move), this).at(this.ply);
  }

  /**
   * After how many moves this line leaves another one that begins with the same position. If it never
   * does, these are all of its moves.
   */
  partingFrom({ moves }: Line): number {
    const parting = this.moves.findIndex((move, i) => !moves[i] || !moveEquals(moves[i], move));
    return parting < 0 ? this.moves.length : parting;
  }

  /** The line without the moves that come after the point on the board. */
  withoutRest(): Line {
    const { positions, moves, ply } = this;
    return new Line(positions.slice(0, ply + 1), moves.slice(0, ply), ply);
  }

  first(): Line {
    return this.at(0);
  }

  back(): Line {
    return this.at(this.ply - 1);
  }

  forward(): Line {
    return this.at(this.ply + 1);
  }

  last(): Line {
    return this.at(this.moves.length);
  }

  /** The line at every point of it, from the position it begins with to its end. */
  steps(): Line[] {
    return this.positions.map((_, ply) => this.at(ply));
  }

  /** The line with the board after so many moves. Nothing changes if there are not that many. */
  at(ply: number): Line {
    if (ply < 0 || ply > this.moves.length || ply === this.ply) return this;
    return new Line(this.positions, this.moves, ply);
  }
}

/**
 * Works out only once what there is to say about a line up to the point on the board, however often
 * somebody asks. That never changes: every position belongs to the moves that have led there.
 */
export function once<T>(work: (line: Line) => T): (line: Line) => T {
  const known = new WeakMap<Chess, { result: T }>();
  return (line) => {
    const { position } = line;
    let found = known.get(position);
    if (!found) known.set(position, (found = { result: work(line) }));
    return found.result;
  };
}
