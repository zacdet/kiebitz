import { castlingSide, Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Color, NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, makeUci, moveEquals, opposite, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { WrongMove } from '../progress/result';
import type { Cost } from '../why/aftermath';
import type { Answer, Question } from '../why/ask';
import { named } from '../why/kinds';
import type { Lost } from '../why/lost';
import type { Motif } from '../why/motifs';
import {
  isMissed,
  isProven,
  reasonFor,
  withoutReason,
  type Missed,
  type NoReason,
  type Reason,
} from '../why/reason';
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
  | 'wrong'
  /** The same, but by now the reply to that move should be there. */
  | 'waiting'
  /** The board shows the reply to the wrong move, and how it may go on after that. */
  | 'reply'
  /** The board is back at the position before the wrong move, and the solution comes next. */
  | 'back'
  /** The player wants to see the solution, but it is still open why their move was wrong. */
  | 'deciding'
  /** The solution is on the board. */
  | 'solution';

/** What comes after a wrong move: the solution, or the player searches on. */
export type AfterWrongMove = 'solution' | 'search';

/** Where the player stands. */
type Status =
  /** They search for a move, or the opponent is about to move. */
  | 'find'
  /** The same, after a wrong move at this position. */
  | 'findBetter'
  /** The better move is on the board, or the last one of a puzzle that is no longer solved. */
  | 'found'
  /** The board shows a wrong move, or what follows it. */
  | 'failed'
  /** They have asked for the solution, and it is about to come. */
  | 'comes'
  /** Everything is found without a wrong move. */
  | 'solved'
  | 'solution';

/** What the player can ask for at the moment. */
export interface Choices {
  /** Their last wrong move, and the reply to it, once more */
  ownMove: boolean;
  /** Which piece has to move */
  hint: boolean;
  /** The rest of the solution, or all of it once everything is found */
  solution: boolean;
}

/** The player's last wrong move, and what there is to know about it so far. */
interface LastWrongMove {
  /** The game up to it. */
  line: Line;
  /** The moves of the puzzle, at the position before it. */
  better: Line;
  /** Why it was wrong, as far as the solution alone can tell. */
  reason?: Missed;
  /** What the engine may still have something to say about. */
  question?: Question;
  /** What the engine has said so far. */
  answer?: Answer;
  /**
   * Whether the board has gone on from the reply before it was clear what the move loses. Then that
   * does not come up in the middle, but the next time that the player sees the reply.
   */
  isLate?: boolean;
  /**
   * What the app says about it next to the better move. Once that is there, it never changes. With
   * `lost` it says nothing there: what the move loses has its place next to the reply.
   */
  said?: Missed | NoReason | 'lost';
}

interface State {
  /** What is on the board, and the moves before it. */
  line: Line;
  phase: Phase;
  after: AfterWrongMove;
  /** Whether the player solved the puzzle: without a single wrong move. Open until that is clear. */
  solved?: boolean;
  /**
   * The game so far, at the position that the attempt has reached. If the player has made a wrong
   * move there, that one comes next, and then the reply to it.
   */
  game: Line;
  /** The moves of the puzzle, at the same position. If all are found: at the one before the last. */
  solution: Line;
  /** The side of the player. */
  player: Color;
  puzzle: Pick<Puzzle, 'area' | 'themes'>;
  /** The themes that the player practises. */
  practised?: readonly string[];
  /** The first wrong move, because that one counts. */
  wrongMove?: WrongMove;
  /** The last one, because that is what the app talks about. */
  lastWrong?: LastWrongMove;
  /** Whether the player has asked which piece has to move. */
  hinted?: boolean;
  /** Whether the player has asked for the solution. */
  asked?: boolean;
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
    after: AfterWrongMove = 'solution',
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
    return this.phase === 'player' && this.line.ply === this.state.game.ply;
  }

  get status(): Status {
    const { game, lastWrong, solved } = this.state;
    switch (this.phase) {
      case 'opponent':
      case 'player':
        if (this.hasJustFound) return 'found';
        return game.ply === lastWrong?.better.ply ? 'findBetter' : 'find';
      case 'complete':
        return solved ? 'solved' : 'found';
      case 'wrong':
      case 'waiting':
      case 'reply':
      case 'back':
        return 'failed';
      case 'deciding':
        return 'comes';
      case 'solution':
        return 'solution';
    }
  }

  /** What the player can ask for. That is nothing before the first wrong move, nor in the test. */
  get choices(): Choices | undefined {
    const { after, asked, game, hinted, lastWrong, stopped } = this.state;
    if (after === 'solution' || !lastWrong) return undefined;
    const isSearching = game.position.turn === this.player && !asked;
    const isWatching = this.phase === 'wrong' || this.phase === 'waiting';
    return {
      ownMove: !isWatching || !!stopped,
      hint: isSearching && !(hinted && this.canMove),
      solution: this.phase !== 'deciding' && this.phase !== 'solution',
    };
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
    return this.state.lastWrong?.question;
  }

  /** What the next pause is for, before it goes on by itself. */
  get pause(): Phase | 'reading' {
    if ((this.isExplaining && this.isUndecided) || this.isLossOpen) return 'deciding';
    if (this.motif || this.reason) return 'reading';
    // The reply has just come onto the board.
    if (this.phase === 'reply' && this.sinceWrongMove === 1) {
      if (this.cost) return 'reading';
      if (this.question) return 'waiting';
    }
    return this.phase;
  }

  /** Whether it waits for the engine, which has said nothing at all so far. */
  get isWithoutAnswer(): boolean {
    return ['waiting', 'deciding'].includes(this.pause) && !this.state.lastWrong!.answer;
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
   * Where the way forward leads when there is nothing more to see of the reply: to where the player
   * searches on, or to the position before the wrong move, where the solution begins.
   */
  get onward(): Line | undefined {
    if (this.phase !== 'reply' || !this.isLatest) return undefined;
    return this.isSolutionNext ? this.state.lastWrong!.better : this.state.game;
  }

  /**
   * Whether the solution follows after the reply. In the test it always does, otherwise once the
   * player has asked for it or found all of it.
   */
  private get isSolutionNext(): boolean {
    const { after, asked } = this.state;
    return after === 'solution' || !!asked || this.hasFoundAll;
  }

  /** Whether the player has made the last move of the puzzle. */
  private get hasFoundAll(): boolean {
    return this.state.game.ply > this.state.solution.ply;
  }

  /** Whether the next move waits for a reason: after the better move, or at the reply. */
  get awaitsReason(): boolean {
    return (this.hasJustFound && this.isUndecided) || this.isLossOpen;
  }

  /**
   * Whether the board has just shown the reply, and the engine still has to decide what the wrong
   * move loses.
   */
  private get isLossOpen(): boolean {
    if (this.phase !== 'reply' || this.sinceWrongMove !== 1) return false;
    const { question, answer, isLate } = this.state.lastWrong!;
    return !!question && answer!.lost === 'open' && !isLate;
  }

  /** What the wrong move costs. That is said once the board has shown the reply. */
  get cost(): Cost | undefined {
    const shown = this.phase === 'back' || (this.phase === 'reply' && this.sinceWrongMove > 0);
    return shown ? this.state.lastWrong!.answer!.cost : undefined;
  }

  /**
   * What there is to say about the solution that is on the board: from its start what it brings, but
   * the motif only from where one can see it. After a wrong move, the reason stands from the
   * position before it on, until the solution has something else to show. That the opponent gives
   * mate, it only says at that position. As long as the reason is open, nothing stands in its place.
   *
   * Whoever searches on reads what they have missed as soon as the better move is on the board. What
   * the wrong move loses, they read next to the reply: it says nothing about the solution.
   */
  get why(): Why | undefined {
    const { why, lastWrong } = this.state;
    const said = lastWrong?.said;
    const reason = said === 'lost' ? undefined : said;
    if (this.phase !== 'solution') {
      if (this.loses) return { reason: this.loses };
      return this.isExplained && reason && reason !== 'opponentMates' ? { reason } : undefined;
    }
    const { gain, motif, theme } = why!;
    const { ply } = this.line;
    if (!reason && !this.isUndecided) return motif && motif.ply > ply ? { gain } : why;
    const place = lastWrong!.better.ply;
    if (ply < place) return motif && motif.ply <= ply ? { gain, motif } : { gain };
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

  /**
   * What stands next to the reply: what the wrong move loses, or at least that the opponent gives
   * mate. In the test, nothing stands there.
   */
  private get loses(): Lost | 'opponentMates' | undefined {
    if (this.state.after === 'solution' || !this.cost) return undefined;
    const { answer, isLate } = this.state.lastWrong!;
    const lost = isLate ? undefined : certainLoss(answer);
    return lost ?? (this.cost === 'mate' ? 'opponentMates' : undefined);
  }

  /** Why the solution works, at the point in it where the board shows that. */
  get motif(): Motif | undefined {
    const motif = this.why?.motif;
    return motif?.ply === this.line.ply ? motif : undefined;
  }

  /**
   * What there is to say about the wrong move, if anything is certain: in the solution at the
   * position before it, otherwise next to the better move.
   */
  private get reason(): Reason | 'opponentMates' | undefined {
    const { better, line } = this.state.lastWrong ?? {};
    const place = this.phase === 'solution' ? better : line;
    const reason = this.why?.reason;
    return this.line.ply === place?.ply && reason !== 'unsure' ? reason : undefined;
  }

  /**
   * Whether the better move that the player has found is on the board, and the app has something to
   * say about the wrong one.
   */
  private get isExplained(): boolean {
    const { game, lastWrong } = this.state;
    if (!lastWrong?.said || !['opponent', 'player', 'complete'].includes(this.phase)) return false;
    return Math.min(game.ply, this.line.ply) >= lastWrong.line.ply;
  }

  /** Whether the last move is the better one after a wrong one, and nothing has followed it yet. */
  private get hasJustFound(): boolean {
    const { game, lastWrong } = this.state;
    const isWaiting = this.phase === 'opponent' || this.phase === 'complete';
    return isWaiting && game.ply === lastWrong?.line.ply;
  }

  /** Whether this is where the app says why the last wrong move was wrong. */
  private get isExplaining(): boolean {
    return this.hasJustFound || this.phase === 'solution';
  }

  /** Whether the engine can still change what there is to say about the wrong move. */
  private get isUndecided(): boolean {
    const { question, reason, answer, said } = this.state.lastWrong ?? {};
    if (!question || said || (reason && isProven(reason))) return false;
    return !answer || (!!reason && answer.isSure === undefined) || answer.lost === 'open';
  }

  /** What the program shows on the board. */
  get marks(): Mark[] {
    const { motif, reason } = this;
    const marks = isMissed(reason) ? reason.marks : [];
    switch (this.phase) {
      case 'opponent':
      case 'complete':
        return this.line.lastMove && this.isLatest ? [...this.badge('right'), ...marks] : marks;
      case 'player':
        return this.state.hinted && this.canMove ? [this.hintMark] : marks;
      case 'wrong':
      case 'waiting':
        return this.badge('wrong');
      case 'reply':
        return this.nextMove();
      case 'back':
      case 'deciding':
        return [];
      case 'solution':
        return motif?.marks ?? [...this.nextMove(), ...marks];
    }
  }

  /** Where the piece stands that has to move. */
  private get hintMark(): Mark {
    return { kind: 'circle', square: path(this.state.solution.forward()).from };
  }

  /** The player wants to know which piece has to move. */
  hint(): Attempt {
    return this.choices?.hint ? this.with({ hinted: true }).search() : this;
  }

  /** The player wants to see their last wrong move again, and the reply to it. */
  replay(): Attempt {
    if (!this.choices?.ownMove) return this;
    const { answer, line } = this.state.lastWrong!;
    const again = this.know({ isLate: false });
    return again.with({ line: answer?.line ?? line, phase: 'wrong', stopped: false });
  }

  /**
   * The player wants to see the solution. If the engine still has to decide about the reason why
   * their move was wrong, the solution waits for that.
   */
  reveal(): Attempt {
    if (!this.choices?.solution) return this;
    const { start } = this;
    const waiting = this.with({ line: start, phase: 'deciding', asked: true, stopped: false });
    return waiting.isUndecided ? waiting : waiting.proceed();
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
    const isComplete = line.position.isCheckmate() || (right && next === next.last());
    if (!isComplete && !right) return this.miss(line);
    const found = this.with({
      line,
      game: line,
      hinted: false,
      ...(isComplete ? { phase: 'complete', solved } : { phase: 'opponent', solution: next }),
    });
    return found.decide();
  }

  /** The move that has just come onto the board is wrong. */
  private miss(line: Line): Attempt {
    const { puzzle, solution: better, lastWrong } = this.state;
    const { promotion } = line.lastMove!;
    // The same one as before: what there is to know about it stays.
    if (lastWrong?.better === better && moveEquals(lastWrong.line.lastMove!, line.lastMove!)) {
      return this.with({ line, phase: 'wrong' });
    }
    const move = makeUci({ ...path(line), promotion });
    const { wrongMove = { ply: better.ply, move } } = this.state;
    const missed = this.with({
      line,
      game: line.back(),
      phase: 'wrong',
      solved: false,
      wrongMove,
      lastWrong: { line, better },
    });
    // Whether a quiet move loses anything, nobody can say for sure.
    if (puzzle.area === 'strategy') return missed;
    const reason = named('puzzles', reasonFor(line, better));
    // A stalemate has no reply.
    const question = line.position.isEnd() ? undefined : { wrong: line, solution: better, reason };
    return missed.know({ reason, question });
  }

  /**
   * The engine says what follows the wrong move. As long as it does not know yet what the move costs
   * or whether the reason is certain, it says more as soon as it does. If it says nothing, there is
   * nothing more to come.
   */
  answer(answer?: Answer): Attempt {
    const { game, line, lastWrong } = this.state;
    if (!lastWrong?.question) return this;
    const known = answer ? this.forPlayer(answer) : lastWrong.answer;
    const answered = this.know({ answer: known, question: answer && lastWrong.question });
    // The board stays where it is, but there may be more to show after that.
    const extended = (line: Line) => line.followedBy(known?.line.at(line.ply).rest ?? []);
    const isHere = game.ply === lastWrong.better.ply;
    const longer = isHere ? answered.with({ game: extended(game) }) : answered;
    switch (this.phase) {
      case 'opponent':
      case 'complete':
      case 'solution':
        return answered.decide();
      case 'player':
        return isHere ? longer.with({ line: extended(line) }) : answered;
      case 'wrong':
      case 'reply':
        return longer.with({ line: extended(line) });
      case 'waiting':
        return longer.with({ line: extended(line), phase: 'wrong' }).proceed();
      case 'deciding':
        return answered.isUndecided ? answered : answered.proceed();
      case 'back':
        return answered;
    }
  }

  /**
   * What the engine has said, as far as the player may see it. How it goes on may lead to what they
   * have yet to find: a move from the solution, or a mate that was already there. The board stops
   * before that. In the test nobody searches on. There a reason only stands at the solution, where
   * what the move loses may matter less than what the player has missed. So it is left out.
   */
  private forPlayer(answer: Answer): Answer {
    if (this.state.after === 'solution') return { ...answer, lost: undefined };
    const { line, better } = this.state.lastWrong!;
    const toFind = better.rest.filter((_, i) => i % 2 === 0);
    const isToFind = (move: NormalMove) =>
      toFind.some((other) => moveEquals(other, move)) || better.play(move).position.isCheckmate();
    const { rest } = answer.line.at(line.ply);
    // Every other move is the opponent's, beginning with the reply.
    const end = rest.findIndex((move, i) => i % 2 === 1 && isToFind(move));
    return end < 0 ? answer : { ...answer, line: line.followedBy(rest.slice(0, end)) };
  }

  /** What happens next without the player. Nothing changes if it is up to them. */
  proceed(): Attempt {
    // The solution is there already, and by now the reason has taken too long.
    if (this.phase === 'solution' && this.isUndecided) return this.settle();
    // Whoever has asked for the solution gets it in any case.
    if (this.state.stopped && this.phase !== 'deciding') return this;
    const { game, solution, lastWrong } = this.state;
    switch (this.phase) {
      case 'opponent': {
        const next = solution.forward();
        const line = game.play(next.lastMove!);
        return this.settle().with({ line, game: line, solution: next, phase: 'player' });
      }
      case 'player':
        return this;
      case 'complete':
      case 'deciding':
        return this.settle().beginSolution(this.start);
      case 'wrong':
        if (lastWrong!.answer) return this.with({ phase: 'reply' });
        return this.question ? this.with({ phase: 'waiting' }) : this.goBack();
      case 'waiting':
        return this.goBack();
      case 'reply': {
        const shown = this.isLossOpen ? this.know({ isLate: true }) : this;
        const line = this.line.forward();
        return line === this.line ? shown.goBack() : shown.with({ line });
      }
      case 'back':
        return this.beginSolution(lastWrong!.better);
      case 'solution': {
        const line = this.line.forward();
        return line === this.line ? this : this.with({ line });
      }
    }
  }

  /** There is nothing more to see of the wrong move: the player searches on, or the solution comes. */
  private goBack(): Attempt {
    if (!this.isSolutionNext) return this.search();
    const { better } = this.state.lastWrong!;
    // What the move costs stays there for a moment.
    if (this.phase === 'reply') return this.with({ line: better, phase: 'back' });
    return this.beginSolution(better);
  }

  /** The game goes on, wherever in it the player is looking. */
  private search(line = this.state.game): Attempt {
    const { turn } = this.state.game.position;
    const phase = turn === this.player ? 'player' : 'opponent';
    return this.with({ line, phase, stopped: false }).decide();
  }

  /** The player looks at another position. */
  browse(line: Line): Attempt {
    if (line === this.line) return this;
    const { game, solution, lastWrong } = this.state;
    switch (this.phase) {
      case 'player':
        // The way forward shows the wrong move that was made here.
        if (line.ply <= game.ply) return this.with({ line });
        return this.with({ line, phase: lastWrong!.answer ? 'reply' : 'wrong' }).stop();
      case 'wrong':
      case 'waiting':
      case 'reply': {
        const { better, line: wrong } = lastWrong!;
        // It is still about the wrong move, or about what follows it.
        if (line.ply >= wrong.ply && line !== this.onward) {
          return this.with({ line, phase: 'reply' }).stop();
        }
        if (!this.isSolutionNext) return this.search(game.at(line.ply));
        return this.beginSolution(line === line.first() ? better.first() : better).stop();
      }
      case 'complete':
        // The way back leads into the solution: by one move, or to where it begins.
        return this.beginSolution(line === line.first() ? solution.first() : solution).stop();
      case 'back':
      case 'deciding':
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
    if (!this.hasFoundAll) return solution;
    const first = solution.first();
    return first.position.turn === player ? first : first.forward();
  }

  /**
   * The solution comes onto the board, and with it the reason why the move was wrong. If the engine
   * still has to decide about that, it follows later. Only in the test nobody waits for it.
   */
  private beginSolution(line: Line): Attempt {
    const { after, solution, player, puzzle, practised } = this.state;
    const from = this.hasFoundAll ? solution.first() : solution;
    const begun = this.with({
      line,
      phase: 'solution',
      why: this.state.why ?? why(from, player, puzzle, practised),
    });
    return after === 'solution' ? begun.settle() : begun.decide();
  }

  /** Once nothing is open any more, the app says why the move was wrong, if this is the place. */
  private decide(): Attempt {
    return this.isExplaining && !this.isUndecided ? this.settle() : this;
  }

  /**
   * What the app says about the wrong move does not change from now on. If that is not certain by
   * now, it stays so: nobody wants to read something else a moment later.
   */
  private settle(): Attempt {
    const { lastWrong, puzzle } = this.state;
    if (!lastWrong || lastWrong.said || puzzle.area === 'strategy') return this;
    const { reason, answer } = lastWrong;
    const isSure = answer?.isSure || (reason && isProven(reason));
    if (isSure && reason) return this.know({ said: reason });
    // It goes by the cost that the message names, so that the two never contradict each other.
    return this.know({ said: certainLoss(answer) ? 'lost' : withoutReason(answer?.cost) });
  }

  /** How many moves the board shows after the wrong one. */
  private get sinceWrongMove(): number {
    return this.line.ply - this.state.lastWrong!.line.ply;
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
  private know(news: Partial<LastWrongMove>): Attempt {
    const lastWrong = { ...this.state.lastWrong!, ...news };
    const { question, reason, answer, said } = lastWrong;
    // Once the test has gone on to the solution, nobody gets to see the reply any more.
    const showsReply = !said || this.state.after === 'search';
    const isOpen =
      !answer ||
      (showsReply && (!answer.cost || answer.lost === 'open')) ||
      (reason && !said && answer.isSure === undefined);
    return this.with({ lastWrong: { ...lastWrong, question: isOpen ? question : undefined } });
  }
}

/** What the wrong move loses, if the engine has made up its mind by now. */
const certainLoss = (answer?: Answer): Lost | undefined =>
  answer?.lost === 'open' ? undefined : answer?.lost;

/** From where to where the last move went. Castling is stored as the king going onto the rook. */
function path(line: Line): { from: Square; to: Square } {
  const { position } = line.back();
  const { from, to } = line.lastMove!;
  const side = castlingSide(position, line.lastMove!);
  return { from, to: side ? kingCastlesTo(position.turn, side) : to };
}
