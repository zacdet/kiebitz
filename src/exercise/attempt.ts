import { castlingSide, Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Color, NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, moveEquals, opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Puzzle } from './puzzle';

type Phase =
  /** The opponent is about to move. */
  | 'opponent'
  /** The player is to move. */
  | 'player'
  /** The attempt is over, and its last move is still on the board. */
  | 'over'
  /** The solution is played, move by move. */
  | 'solution'
  /** The solution is there to look at. */
  | 'done';

interface State {
  /** What is on the board, and the moves before it. */
  line: Line;
  phase: Phase;
  /** Whether the player solved the puzzle. Open as long as the attempt is running. */
  solved?: boolean;
  /** The whole solution, at the point the attempt has reached. When it is over: where to show it from. */
  solution: Line;
  /** The side of the player. */
  player: Color;
}

/** One attempt at a puzzle. Attempts never change; every step makes a new one. */
export class Attempt {
  private constructor(private readonly state: State) {}

  /** Starts in the position before the opponent's move. */
  static at({ fen, moves }: Pick<Puzzle, 'fen' | 'moves'>): Attempt {
    const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    const line = Line.from(position);
    const solution = moves.reduce((line, uci) => line.play(parseUci(uci) as NormalMove), line);
    return new Attempt({
      line,
      phase: 'opponent',
      solution: solution.first(),
      player: opposite(position.turn),
    });
  }

  get line(): Line {
    return this.state.line;
  }

  get phase(): Phase {
    return this.state.phase;
  }

  get solved(): boolean | undefined {
    return this.state.solved;
  }

  get player(): Color {
    return this.state.player;
  }

  get canMove(): boolean {
    return this.phase === 'player' && this.isLatest;
  }

  /** What the program shows on the board. */
  get marks(): Mark[] {
    switch (this.phase) {
      case 'opponent':
        return this.line.lastMove && this.isLatest ? this.badge('right') : [];
      case 'player':
        return [];
      case 'over':
        return this.badge(this.solved ? 'right' : 'wrong');
      case 'solution':
      case 'done':
        return this.nextMove();
    }
  }

  /** The player's move. */
  play(move: NormalMove): Attempt {
    if (!this.canMove) return this;
    const line = this.line.play(move);
    if (line === this.line) return this;
    const solution = this.state.solution.forward();
    const right = moveEquals(line.lastMove!, solution.lastMove!);
    // A solution holds only one of several mates.
    if (line.position.isCheckmate() || (right && solution === solution.last())) {
      const start = solution.first().forward();
      return this.with({ line, solution: start, phase: 'over', solved: true });
    }
    if (!right) return this.with({ line, phase: 'over', solved: false });
    return this.with({ line, solution, phase: 'opponent' });
  }

  /** What happens next without the player. Nothing changes if it is up to them. */
  proceed(): Attempt {
    switch (this.phase) {
      case 'opponent': {
        const solution = this.state.solution.forward();
        const line = this.line.last().play(solution.lastMove!);
        return this.with({ line, solution, phase: 'player' });
      }
      case 'over':
        return this.with({ line: this.state.solution, phase: 'solution' });
      case 'solution': {
        const line = this.line.forward();
        return this.with({ line, phase: line === line.last() ? 'done' : 'solution' });
      }
      case 'player':
      case 'done':
        return this;
    }
  }

  /** The player looks at another position. The solution then no longer plays by itself. */
  browse(line: Line): Attempt {
    switch (this.phase) {
      case 'over':
        return this.with({ line: this.state.solution, phase: 'done' });
      case 'solution':
        return this.with({ line, phase: 'done' });
      default:
        return this.with({ line });
    }
  }

  /** Whether the board shows the position after all moves so far. */
  private get isLatest(): boolean {
    return this.line === this.line.last();
  }

  /** ✓ or ✗ on the last move. */
  private badge(kind: 'right' | 'wrong'): Mark[] {
    return [{ kind, square: path(this.line).to }];
  }

  private nextMove(): Mark[] {
    const next = this.line.forward();
    return next === this.line ? [] : [{ kind: 'arrow', ...path(next) }];
  }

  private with(changes: Partial<State>): Attempt {
    return new Attempt({ ...this.state, ...changes });
  }
}

/** From where to where the last move went. Castling is stored as the king going onto the rook. */
function path(line: Line): { from: Square; to: Square } {
  const { position } = line.back();
  const { from, to } = line.lastMove!;
  const side = castlingSide(position, line.lastMove!);
  return { from, to: side ? kingCastlesTo(position.turn, side) : to };
}
