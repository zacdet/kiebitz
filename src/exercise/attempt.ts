import { castlingSide, Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Color, NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, makeUci, moveEquals, opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { WrongMove } from '../progress/result';
import type { Aftermath, Cost } from '../why/aftermath';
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
  /** The same, but by now the reply to that move should be there. */
  | 'waiting'
  /** The board shows the reply to the wrong move, and how it may go on after that. */
  | 'reply'
  /** The board is back at the position before the wrong move. */
  | 'back'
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
  /** The move that ended the attempt, unless it solved the puzzle. */
  wrongMove?: WrongMove;
  /** The game up to that move, for as long as the engine may have something to say about it. */
  question?: Line;
  /** What the engine has said so far. */
  aftermath?: Aftermath;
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

  /** What there is to keep about a wrong move. */
  get wrongMove(): WrongMove | undefined {
    return this.state.wrongMove;
  }

  /**
   * The game up to the wrong move, for as long as the engine may say what follows it. It may even
   * when the board does not wait for that any more. Then the app learns how long the engine takes.
   */
  get question(): Line | undefined {
    return this.state.question;
  }

  /** What the next pause is for, before it goes on by itself. */
  get pause(): Phase | 'reading' {
    if (this.motif) return 'reading';
    // The reply has just come onto the board.
    if (this.phase === 'reply' && this.sinceWrongMove === 1) {
      if (this.cost) return 'reading';
      if (this.question) return 'waiting';
    }
    return this.phase;
  }

  /**
   * What the board shows after a wrong move: the reply, or how it can go on after that. The arrow
   * is about the move that comes next.
   */
  get shows(): 'reply' | 'continuation' | undefined {
    if (this.phase !== 'reply') return undefined;
    const next = this.isLatest ? 0 : 1;
    return this.sinceWrongMove + next === 1 ? 'reply' : 'continuation';
  }

  /**
   * Where the way forward leads when there is nothing more to see of the reply: to the position
   * before the wrong move, where the solution begins.
   */
  get onward(): Line | undefined {
    return this.phase === 'reply' && this.isLatest ? this.state.solution : undefined;
  }

  /** What the wrong move costs. That is said once the board has shown the reply. */
  get cost(): Cost | undefined {
    const shown = this.phase === 'back' || (this.phase === 'reply' && this.sinceWrongMove > 0);
    return shown ? this.state.aftermath!.cost : undefined;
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
      case 'waiting':
        return this.badge(this.solved ? 'right' : 'wrong');
      case 'reply':
        return this.nextMove();
      case 'back':
        return [];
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
    const over = this.with({ line, phase: 'over', solved, why: reason });
    if (solved) return over;
    const { promotion } = line.lastMove!;
    const wrongMove = { ply: this.line.ply, move: makeUci({ ...path(line), promotion }) };
    // Whether a quiet move loses anything, nobody can say for sure. And a stalemate has no reply.
    const open = puzzle.area !== 'strategy' && !line.position.isEnd();
    return over.with({ wrongMove, question: open ? line : undefined });
  }

  /**
   * The engine says what follows the wrong move. If it does not know yet what the move costs, it
   * says it again as soon as it does. If it says nothing, there is nothing more to come.
   */
  answer(aftermath?: Aftermath): Attempt {
    if (!this.question) return this;
    if (this.phase === 'solution') return this.with({ question: undefined });
    const known = aftermath ?? this.state.aftermath;
    const question = aftermath && !aftermath.cost ? this.question : undefined;
    const answered = this.with({ question, aftermath: known });
    if (this.phase === 'back') return answered;
    if (this.phase === 'reply') {
      // The board stays where it is, but there may be more to show after that.
      const { rest } = known!.line.at(this.line.ply);
      return answered.with({ line: this.line.followedBy(rest) });
    }
    const shown = answered.with({ phase: 'over', line: known?.line ?? this.line });
    return this.phase === 'waiting' ? shown.proceed() : shown;
  }

  /** What happens next without the player. Nothing changes if it is up to them. */
  proceed(): Attempt {
    if (this.state.stopped) return this;
    const { solution } = this.state;
    switch (this.phase) {
      case 'opponent': {
        const next = solution.forward();
        const line = this.line.last().play(next.lastMove!);
        return this.with({ line, solution: next, phase: 'player' });
      }
      case 'over':
        if (this.state.aftermath) return this.with({ phase: 'reply' });
        return this.question ? this.with({ phase: 'waiting' }) : this.showSolution();
      case 'reply': {
        const line = this.line.forward();
        if (line !== this.line) return this.with({ line });
        return this.with({ line: solution, phase: 'back' });
      }
      case 'waiting':
      case 'back':
        return this.showSolution();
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
    const { solution } = this.state;
    switch (this.phase) {
      case 'over':
      case 'waiting':
      case 'reply': {
        if (line.ply > solution.ply) return this.with({ line, phase: 'reply' }).stop();
        // The way back leads into the solution: by one move, or to where it begins.
        const there = line === line.first() ? solution.first() : solution;
        return this.with({ line: there, phase: 'solution' }).stop();
      }
      case 'back':
        return this.with({ line, phase: 'solution' }).stop();
      default:
        return this.with({ line }).stop();
    }
  }

  /** The player has a closer look at the position. The solution then no longer plays by itself. */
  stop(): Attempt {
    return this.solved === undefined ? this : this.with({ stopped: true });
  }

  /**
   * Whoever solved the puzzle sees the whole solution. The others see the rest of it, but from no
   * later than where the board shows why it works.
   */
  private showSolution(): Attempt {
    const { solution, solved, player } = this.state;
    const first = solution.first();
    const motif = this.state.why?.motif;
    let line = solution;
    if (solved) line = first.position.turn === player ? first : first.forward();
    if (motif && motif.ply < line.ply) line = line.at(motif.ply);
    return this.with({ line, phase: 'solution' });
  }

  /** How many moves the board shows after the wrong one. */
  private get sinceWrongMove(): number {
    return this.line.ply - this.state.solution.ply - 1;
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
