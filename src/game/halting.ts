import type { NormalMove } from 'chessops/types';
import type { Blunder } from '../blunder/blunder';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import { nextMove, path } from '../board/path';
import { writeMove } from '../engine/uci';
import { pauses, withoutSolution } from '../why/aftermath';
import { isWorthTheWait, PATIENCE } from '../why/ask';
import type { WhyBlunder } from '../why/game';
import type { Reason } from '../why/reason';
import type { Halt } from './entry';

type Phase =
  /** The blunder is on the board. */
  | 'blunder'
  /** The board shows the best reply, and how it may go on after that. */
  | 'reply'
  /** The board is back at the position before the blunder, and the player can move. */
  | 'back'
  /** The board shows the best move. */
  | 'solution';

interface State {
  blunder: Blunder;
  phase: Phase;
  /** What is on the board, and the moves before and after it. */
  line: Line;
  /** Why it was wrong, as far as that is certain. Open as long as nobody has decided that. */
  why?: WhyBlunder;
  /** Whether the player has asked which piece has to move. */
  hinted?: boolean;
  /** Whether the player has asked for the best move. */
  asked?: boolean;
}

/** What there is to see since a game has stopped. It never changes; every step makes a new one. */
export class Halting {
  private constructor(private readonly state: State) {}

  static at({ line, better, cost }: Blunder): Halting {
    const blunder = { cost, better, line: withoutSolution(line, better) };
    return new Halting({ blunder, phase: 'blunder', line: blunder.line });
  }

  get line(): Line {
    return this.state.line;
  }

  get canMove(): boolean {
    return this.state.phase === 'back';
  }

  /** What the board shows. If that is nothing, it is up to the player. */
  get shows(): 'blunder' | 'reply' | 'continuation' | 'solution' | 'nothing' {
    const { blunder, line, phase } = this.state;
    if (phase === 'back') return 'nothing';
    return phase === 'reply' && line.ply > blunder.line.ply + 1 ? 'continuation' : phase;
  }

  /** What the player can ask for. */
  get choices(): { hint: boolean; solution: boolean } {
    const { asked, hinted } = this.state;
    return { hint: !asked && !hinted, solution: !asked };
  }

  /** The best move. */
  get best(): NormalMove {
    return this.state.blunder.better.forward().lastMove!;
  }

  /** What the blunder costs. That is said once the board has shown the reply, and then it stays. */
  get cost(): Blunder['cost'] | undefined {
    const { blunder, line, phase } = this.state;
    const isYetToCome = phase === 'blunder' || phase === 'reply';
    return isYetToCome && this.hasReply && line.ply === blunder.line.ply ? undefined : blunder.cost;
  }

  /**
   * The one sentence below that: why it was wrong, that at least something was missed, or that
   * nobody knows for sure. What the player has missed, it only says along with the solution.
   */
  get says(): Reason | 'missed' | 'unsure' | 'open' | undefined {
    const { asked, why } = this.state;
    if (!this.cost) return undefined;
    if (!why) return 'open';
    if (asked && why.missed) return why.missed;
    return why.lost ?? (why.missed ? 'missed' : 'unsure');
  }

  /** Whether it is clear by now why it was wrong, or that nobody can say. */
  get isDecided(): boolean {
    return !!this.state.why;
  }

  /** What there is to keep about it. */
  get entry(): Halt {
    const { blunder, why } = this.state;
    const { cost, line } = blunder;
    const { lost, missed } = why ?? {};
    return {
      kind: 'halt',
      move: writeMove(line.back().position, line.lastMove!),
      cost,
      ...(lost && { lost }),
      ...(missed && { missed }),
    };
  }

  /** What the program shows on the board. */
  get marks(): Mark[] {
    const { asked, blunder, hinted, line, phase, why } = this.state;
    const { better } = blunder;
    if (phase === 'blunder') return [{ kind: 'wrong', square: path(line).to }];
    if (phase === 'reply') return this.proof ?? nextMove(line, better.position.turn);
    if (line.ply > better.ply) return [];
    const [best] = nextMove(better, better.position.turn);
    if (asked) return [best!, ...(why?.missed?.marks ?? [])];
    return hinted ? [{ kind: 'circle', square: path(better.forward()).from }] : [];
  }

  /** After so many milliseconds, it goes on by itself. If it is up to the player, there are none. */
  get pause(): number | undefined {
    const { phase } = this.state;
    if (phase === 'back') return undefined;
    if (phase === 'solution') return pauses.solution;
    if (phase === 'blunder') return this.hasReply ? pauses.wrong : pauses.reading;
    if (!this.hasJustReplied) return pauses.reply;
    // What it costs has just come up, and maybe it is worth waiting for the reason as well.
    return this.isDecided || !isWorthTheWait() ? pauses.reading : PATIENCE;
  }

  /** Whether the reply is the last move on the board. That is where the app says why. */
  get hasJustReplied(): boolean {
    const { blunder, line, phase } = this.state;
    return phase === 'reply' && line.ply === blunder.line.ply + 1;
  }

  /** What happens next without the player. */
  proceed(): Halting {
    const { line, phase } = this.state;
    if (phase === 'blunder' && this.hasReply) return this.with({ phase: 'reply' });
    const next = line.forward();
    return next === line || phase === 'back' ? this.goBack() : this.with({ line: next });
  }

  /** The board goes back to the position before the blunder. */
  goBack(): Halting {
    return this.with({ phase: 'back', line: this.state.blunder.better });
  }

  /** The player wants to know which piece has to move. */
  hint(): Halting {
    return this.with({ hinted: true }).goBack();
  }

  /** The player wants to see the best move. */
  reveal(): Halting {
    return this.with({ asked: true, phase: 'solution', line: this.state.blunder.better });
  }

  /** It is clear why it was wrong, or that nobody can say. */
  decide(why: WhyBlunder): Halting {
    return this.with({ why });
  }

  /** What proves next to the reply that the blunder loses something. */
  private get proof(): Mark[] | undefined {
    return this.hasJustReplied ? this.state.why?.lost?.marks : undefined;
  }

  /** If the blunder has ended the game, there is none. */
  private get hasReply(): boolean {
    return this.state.blunder.line.rest.length > 0;
  }

  private with(changes: Partial<State>): Halting {
    return new Halting({ ...this.state, ...changes });
  }
}
