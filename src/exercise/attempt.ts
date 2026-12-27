import { castlingSide, Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Color, NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, moveEquals, opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Motif } from '../why/motifs';
import { why, type Why } from '../why/why';
import type { Puzzle } from './puzzle';

type Phase =
  /** The opponent is about to move. */
  | 'opponent'
  /** The player is to move. */
  | 'player'
  /** The attempt is over, and its last move is still on the board. */
  | 'over'
  /** The solution is on the board. */
  | 'solution';

interface State {
  /** What is on the board, and the moves before it. */
  line: Line;
  phase: Phase;
  /** Whether the player solved the puzzle. Open as long as the attempt is running. */
  solved?: boolean;
  /**
   * The moves of the puzzle, at the position the attempt has reached. When it is over: at the one
   * before its last move.
   */
  solution: Line;
  /** The side of the player. */
  player: Color;
  puzzle: Pick<Puzzle, 'area' | 'themes'>;
  /** The themes that the player practises. */
  practised?: readonly string[];
  /** What the solution brings, and why it works. Known when the attempt is over. */
  why?: Why;
  /** The player has a closer look: nothing goes on by itself any more. */
  stopped?: boolean;
}

/** One attempt at a puzzle. Attempts never change; every step makes a new one. */
export class Attempt {
  private constructor(private readonly state: State) {}

  static at(
    puzzle: Pick<Puzzle, 'fen' | 'moves' | 'area' | 'themes'>,
    practised?: readonly string[],
  ): Attempt {
    const { fen, moves } = puzzle;
    const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    const line = Line.from(position);
    const solution = moves.reduce((line, uci) => line.play(parseUci(uci) as NormalMove), line);
    // The last move is the player's.
    const player = opposite(solution.position.turn);
    return new Attempt({
      line,
      phase: position.turn === player ? 'player' : 'opponent',
      solution: solution.first(),
      player,
      puzzle,
      practised,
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

  /**
   * What there is to say about the solution that is on the board: from its start what it brings, but
   * the motif only from where one can see it.
   */
  get why(): Why | undefined {
    const { why } = this.state;
    if (this.phase !== 'solution' || !why) return undefined;
    return why.motif && why.motif.ply > this.line.ply ? { gain: why.gain } : why;
  }

  /** Why the solution works, at the point in it where the board shows that. */
  get motif(): Motif | undefined {
    const motif = this.why?.motif;
    return motif?.ply === this.line.ply ? motif : undefined;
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
        return this.motif?.marks ?? this.nextMove();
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
    const solved = line.position.isCheckmate() || (right && solution === solution.last());
    if (!solved && right) return this.with({ line, solution, phase: 'opponent' });
    const { player, puzzle, practised } = this.state;
    const reason = why(solution.first(), player, puzzle, practised);
    return this.with({ line, phase: 'over', solved, why: reason });
  }

  /** What happens next without the player. Nothing changes if it is up to them. */
  proceed(): Attempt {
    if (this.state.stopped) return this;
    const { solution, solved, player } = this.state;
    switch (this.phase) {
      case 'opponent': {
        const next = solution.forward();
        const line = this.line.last().play(next.lastMove!);
        return this.with({ line, solution: next, phase: 'player' });
      }
      case 'over': {
        // Whoever solved the puzzle sees the whole solution. The others see the rest of it, but
        // from no later than where the board shows why it works.
        const first = solution.first();
        const motif = this.state.why?.motif;
        let line = solution;
        if (solved) line = first.position.turn === player ? first : first.forward();
        while (motif && motif.ply < line.ply) line = line.back();
        return this.with({ line, phase: 'solution' });
      }
      case 'solution': {
        const line = this.line.forward();
        return line === this.line ? this : this.with({ line });
      }
      case 'player':
        return this;
    }
  }

  /** The player looks at another position. */
  browse(line: Line): Attempt {
    if (line === this.line) return this;
    if (this.phase !== 'over') return this.with({ line }).stop();
    // The way back leads into the solution: by one move, or to where it begins.
    const { solution } = this.state;
    const there = line === line.first() ? solution.first() : solution;
    return this.with({ line: there, phase: 'solution' }).stop();
  }

  /** The player has a closer look at the position. The solution then no longer plays by itself. */
  stop(): Attempt {
    return this.solved === undefined ? this : this.with({ stopped: true });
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
    if (next === this.line) return [];
    const theirs = this.line.position.turn !== this.player;
    return [{ kind: 'arrow', ...path(next), ...(theirs && { theirs }) }];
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
