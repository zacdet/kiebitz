import { castlingSide, Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Color, NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, makeUci, moveEquals, opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { WrongMove } from '../progress/result';
import type { Cost } from '../why/aftermath';
import type { Answer, Question } from '../why/ask';
import type { Motif } from '../why/motifs';
import { isProven, reasonFor, withoutReason, type Reason } from '../why/reason';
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
  /** Why it was wrong, as far as the solution alone can tell. */
  reason?: Reason;
  /** What the engine may still have something to say about. */
  question?: Question;
  /** What the engine has said so far. */
  answer?: Answer;
  /**
   * What the solution brings, and why it works. Known when the attempt is over. The reason why the
   * move was wrong is added when the solution begins.
   */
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
   * What the engine may still say something about. If it has said nothing at all, that is also there
   * when the board does not wait for it any more. Then the app learns how long the engine takes.
   */
  get question(): Question | undefined {
    return this.state.question;
  }

  /** What the next pause is for, before it goes on by itself. */
  get pause(): Phase | 'reading' {
    if (this.motif || this.reason) return 'reading';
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
    return shown ? this.state.answer!.cost : undefined;
  }

  /**
   * What there is to say about the solution that is on the board: from its start what it brings, but
   * the motif only from where one can see it. After a wrong move, the reason stands from the
   * position before it on, until the solution has something else to show. That the opponent gives
   * mate, it only says at that position.
   */
  get why(): Why | undefined {
    const { why, solution } = this.state;
    if (this.phase !== 'solution' || !why) return undefined;
    const { gain, motif, theme, reason } = why;
    const { ply } = this.line;
    if (!reason) return motif && motif.ply > ply ? { gain } : why;
    if (ply < solution.ply) return { gain };
    // What one can see there already belongs to the reason.
    const later = motif && motif.ply > solution.ply ? motif : undefined;
    if (later && later.ply <= ply) return { gain, motif: later };
    if (typeof reason === 'string' && ply > solution.ply) {
      if (!later && theme) return { gain, theme };
      // Next to the better move, it would sound as if that one led to the mate.
      if (reason === 'opponentMates') return { gain };
    }
    return { gain, reason };
  }

  /** Why the solution works, at the point in it where the board shows that. */
  get motif(): Motif | undefined {
    const motif = this.why?.motif;
    return motif?.ply === this.line.ply ? motif : undefined;
  }

  /** What there is to say about the wrong move, at the position before it, if anything is certain. */
  private get reason(): Reason | 'opponentMates' | undefined {
    const reason = this.why?.reason;
    const isThere = this.line.ply === this.state.solution.ply;
    return isThere && reason !== 'unsure' ? reason : undefined;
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
      case 'solution': {
        const { motif, reason } = this;
        const marks = typeof reason === 'object' ? reason.marks : [];
        return motif?.marks ?? [...this.nextMove(), ...marks];
      }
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
    const rest = solved ? solution.first() : solution.back();
    const over = this.with({
      line,
      phase: 'over',
      solved,
      why: why(rest, player, puzzle, practised),
    });
    if (solved) return over;
    const { promotion } = line.lastMove!;
    const wrongMove = { ply: this.line.ply, move: makeUci({ ...path(line), promotion }) };
    // Whether a quiet move loses anything, nobody can say for sure.
    if (puzzle.area === 'strategy') return over.with({ wrongMove });
    const reason = reasonFor(line, rest);
    // A stalemate has no reply.
    const question = line.position.isEnd() ? undefined : { wrong: line, reason };
    return over.with({ wrongMove, reason, question });
  }

  /**
   * The engine says what follows the wrong move. As long as it does not know yet what the move costs
   * or whether the reason is certain, it says more as soon as it does. If it says nothing, there is
   * nothing more to come.
   */
  answer(answer?: Answer): Attempt {
    if (!this.question) return this;
    if (this.phase === 'solution') return this.with({ question: undefined });
    const known = answer ?? this.state.answer;
    const isOpen =
      answer && (!answer.cost || (this.question.reason && answer.isSure === undefined));
    const answered = this.with({ question: isOpen ? this.question : undefined, answer: known });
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
        if (this.state.answer) return this.with({ phase: 'reply' });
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
        return this.beginSolution(line === line.first() ? solution.first() : solution).stop();
      }
      case 'back':
        return this.beginSolution(line).stop();
      default:
        return this.with({ line }).stop();
    }
  }

  /** The player has a closer look at the position. The solution then no longer plays by itself. */
  stop(): Attempt {
    return this.solved === undefined ? this : this.with({ stopped: true });
  }

  /** Whoever solved the puzzle sees the whole solution. The others see the rest of it. */
  private showSolution(): Attempt {
    const { solution, solved, player } = this.state;
    if (!solved) return this.beginSolution(solution);
    const first = solution.first();
    return this.beginSolution(first.position.turn === player ? first : first.forward());
  }

  /**
   * The solution comes onto the board, and with it the reason why the move was wrong. If that is
   * not certain by now, it stays so: nobody wants to read something else a moment later.
   */
  private beginSolution(line: Line): Attempt {
    const { why, reason, answer, wrongMove, puzzle, question } = this.state;
    const isSure = answer?.isSure || (reason && isProven(reason));
    const hasReason = wrongMove && puzzle.area !== 'strategy';
    // It goes by the cost that the message names, so that the two never contradict each other.
    const said = (isSure && reason) || withoutReason(answer?.cost);
    return this.with({
      line,
      phase: 'solution',
      why: { ...why, ...(hasReason && { reason: said }) },
      question: answer ? undefined : question,
    });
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
