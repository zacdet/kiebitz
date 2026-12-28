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
import { isProven, reasonFor, withoutReason, type NoReason, type Reason } from '../why/reason';
import { why, type Why } from '../why/why';
import type { Puzzle } from './puzzle';

type Phase =
  /** The opponent is about to move. */
  | 'opponent'
  /** The player is to move. */
  | 'player'
  /** Everything is found, and the last move is still on the board. */
  | 'complete'
  /** The player has made a wrong move, and it is still on the board. */
  | 'over'
  /** The same, but by now the reply to that move should be there. */
  | 'waiting'
  /** The board shows the reply to the wrong move, and how it may go on after that. */
  | 'reply'
  /** The board is back at the position before the wrong move, and the solution comes next. */
  | 'back'
  /** The solution is on the board. */
  | 'solution';

/** What comes after a wrong move: the solution, or the player searches on. */
export type AfterMistake = 'solution' | 'search';

/** A wrong move, and what there is to know about it so far. */
interface Mistake {
  /** The game up to it. */
  wrong: Line;
  /** The moves of the puzzle, at the position before it. */
  better: Line;
  /** Why it was wrong, as far as the solution alone can tell. */
  reason?: Reason;
  /** What the engine may still have something to say about. */
  question?: Question;
  /** What the engine has said so far. */
  answer?: Answer;
  /** What the app says about it next to the better move. Once that is there, it never changes. */
  said?: Reason | NoReason;
}

interface State {
  /** What is on the board, and the moves before it. */
  line: Line;
  phase: Phase;
  after: AfterMistake;
  /** Whether the player solved the puzzle: without a single wrong move. Open until that is clear. */
  solved?: boolean;
  /** The game so far, at the position that the attempt has reached. */
  game: Line;
  /** The moves of the puzzle, at the same position. If all are found: at the one before the last. */
  solution: Line;
  /** The side of the player. */
  player: Color;
  puzzle: Pick<Puzzle, 'area' | 'themes'>;
  /** The themes that the player practises. */
  practised?: readonly string[];
  /** The first wrong move. */
  wrongMove?: WrongMove;
  /** The last one. */
  mistake?: Mistake;
  /** What the solution brings, and why it works. Known as soon as it is on the board. */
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
    after: AfterMistake = 'solution',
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
      after,
      game: line,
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
    return this.state.mistake?.question;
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
    return this.phase === 'reply' && this.isLatest ? this.state.mistake!.better : undefined;
  }

  /** What the wrong move costs. That is said once the board has shown the reply. */
  get cost(): Cost | undefined {
    const shown = this.phase === 'back' || (this.phase === 'reply' && this.sinceWrongMove > 0);
    return shown ? this.state.mistake!.answer!.cost : undefined;
  }

  /**
   * What there is to say about the solution that is on the board: from its start what it brings, but
   * the motif only from where one can see it. After a wrong move, the reason stands from the
   * position before it on, until the solution has something else to show. That the opponent gives
   * mate, it only says at that position.
   */
  get why(): Why | undefined {
    const { why, mistake } = this.state;
    if (this.phase !== 'solution' || !why) return undefined;
    const { gain, motif, theme } = why;
    const { ply } = this.line;
    const reason = mistake?.said;
    if (!reason) return motif && motif.ply > ply ? { gain } : why;
    const place = mistake.better.ply;
    if (ply < place) return { gain };
    // What one can see there already belongs to the reason.
    const later = motif && motif.ply > place ? motif : undefined;
    if (later && later.ply <= ply) return { gain, motif: later };
    if (typeof reason === 'string' && ply > place) {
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
    const isThere = this.line.ply === this.state.mistake?.better.ply;
    return isThere && reason !== 'unsure' ? reason : undefined;
  }

  /** What the program shows on the board. */
  get marks(): Mark[] {
    switch (this.phase) {
      case 'opponent':
        return this.line.lastMove && this.isLatest ? this.badge('right') : [];
      case 'player':
      case 'back':
        return [];
      case 'complete':
        return this.badge('right');
      case 'over':
      case 'waiting':
        return this.badge('wrong');
      case 'reply':
        return this.nextMove();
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
    const { solved = true, solution } = this.state;
    const next = solution.forward();
    const right = moveEquals(line.lastMove!, next.lastMove!);
    // A solution holds only one of several mates.
    if (line.position.isCheckmate() || (right && next === next.last())) {
      return this.with({ line, game: line, phase: 'complete', solved });
    }
    if (right) return this.with({ line, game: line, solution: next, phase: 'opponent' });
    return this.miss(line);
  }

  /** The move that has just come onto the board is wrong. */
  private miss(line: Line): Attempt {
    const { puzzle, solution: better } = this.state;
    const { promotion } = line.lastMove!;
    const move = makeUci({ ...path(line), promotion });
    // Only the first one counts.
    const { wrongMove = { ply: better.ply, move } } = this.state;
    const over = this.with({
      line,
      phase: 'over',
      solved: false,
      wrongMove,
      mistake: { wrong: line, better },
    });
    // Whether a quiet move loses anything, nobody can say for sure.
    if (puzzle.area === 'strategy') return over;
    const reason = reasonFor(line, better);
    // A stalemate has no reply.
    const question = line.position.isEnd() ? undefined : { wrong: line, reason };
    return over.know({ reason, question });
  }

  /**
   * The engine says what follows the wrong move. As long as it does not know yet what the move costs
   * or whether the reason is certain, it says more as soon as it does. If it says nothing, there is
   * nothing more to come.
   */
  answer(answer?: Answer): Attempt {
    const { question, reason, answer: before } = this.state.mistake ?? {};
    if (!question) return this;
    if (this.phase === 'solution') return this.know({ question: undefined });
    const known = answer ?? before;
    const isOpen = answer && (!answer.cost || (reason && answer.isSure === undefined));
    const answered = this.know({ question: isOpen ? question : undefined, answer: known });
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
    const { game, solution, mistake } = this.state;
    switch (this.phase) {
      case 'opponent': {
        const next = solution.forward();
        const line = game.play(next.lastMove!);
        return this.with({ line, game: line, solution: next, phase: 'player' });
      }
      case 'player':
        return this;
      case 'complete':
        return this.beginSolution(this.start);
      case 'over':
        if (mistake!.answer) return this.with({ phase: 'reply' });
        return this.question ? this.with({ phase: 'waiting' }) : this.goBack();
      case 'waiting':
        return this.goBack();
      case 'reply': {
        const line = this.line.forward();
        return line === this.line ? this.goBack() : this.with({ line });
      }
      case 'back':
        return this.beginSolution(mistake!.better);
      case 'solution': {
        const line = this.line.forward();
        return line === this.line ? this : this.with({ line });
      }
    }
  }

  /** There is nothing more to see of the wrong move, and the board goes back to where it was made. */
  private goBack(): Attempt {
    const { after, game, mistake } = this.state;
    if (after === 'search') return this.with({ line: game, phase: 'player' });
    const { better } = mistake!;
    // What the move costs stays there for a moment.
    if (this.phase === 'reply') return this.with({ line: better, phase: 'back' });
    return this.beginSolution(better);
  }

  /** The player looks at another position. */
  browse(line: Line): Attempt {
    if (line === this.line) return this;
    const { solution } = this.state;
    switch (this.phase) {
      case 'complete':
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
    // The opponent does not wait, and the player has all the time there is.
    const isRunning = this.phase === 'opponent' || this.phase === 'player';
    return isRunning ? this : this.with({ stopped: true });
  }

  /** Where the solution begins: whoever has found all of it sees the whole, the others the rest. */
  private get start(): Line {
    const { solution, player } = this.state;
    if (this.phase !== 'complete') return solution;
    const first = solution.first();
    return first.position.turn === player ? first : first.forward();
  }

  /**
   * The solution comes onto the board, and with it the reason why the move was wrong. If that is
   * not certain by now, it stays so: nobody wants to read something else a moment later.
   */
  private beginSolution(line: Line): Attempt {
    const { solution, player, puzzle, practised } = this.state;
    const from = this.phase === 'complete' ? solution.first() : solution;
    return this.settle().with({
      line,
      phase: 'solution',
      why: this.state.why ?? why(from, player, puzzle, practised),
    });
  }

  /** What the app says about the wrong move does not change from now on. */
  private settle(): Attempt {
    const { mistake, puzzle } = this.state;
    if (!mistake || puzzle.area === 'strategy') return this;
    const { reason, answer, question } = mistake;
    const isSure = answer?.isSure || (reason && isProven(reason));
    return this.know({
      // It goes by the cost that the message names, so that the two never contradict each other.
      said: (isSure && reason) || withoutReason(answer?.cost),
      question: answer ? undefined : question,
    });
  }

  /** How many moves the board shows after the wrong one. */
  private get sinceWrongMove(): number {
    return this.line.ply - this.state.mistake!.wrong.ply;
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

  /** There is something new to know about the last wrong move. */
  private know(news: Partial<Mistake>): Attempt {
    return this.with({ mistake: { ...this.state.mistake!, ...news } });
  }
}

/** From where to where the last move went. Castling is stored as the king going onto the rook. */
function path(line: Line): { from: Square; to: Square } {
  const { position } = line.back();
  const { from, to } = line.lastMove!;
  const side = castlingSide(position, line.lastMove!);
  return { from, to: side ? kingCastlesTo(position.turn, side) : to };
}
