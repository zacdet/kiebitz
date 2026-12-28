import type { NormalMove } from 'chessops/types';
import type { Line } from '../board/line';
import type { Engine } from '../engine/engine';
import type { AttemptMade } from '../progress/result';
import { pauses as aftermathPauses } from '../why/aftermath';
import { askAbout, isWorthTheWait, PATIENCE, type Question } from '../why/ask';
import type { Attempt } from './attempt';

/** How long the board waits before it goes on by itself, in milliseconds. */
const pauses: Partial<Record<Attempt['pause'], number>> = {
  ...aftermathPauses,
  opponent: 600,
  complete: 1000,
  // For the reply, on top of the second before. And then for what the move costs.
  waiting: PATIENCE - aftermathPauses.wrong,
  back: 1000,
  // For the reason why a move was wrong
  deciding: PATIENCE,
};

interface Listeners {
  /** Something has changed: the player has done something, the board has gone on, or both. */
  onchange: (attempt: Attempt) => void;
  /**
   * It is clear whether the puzzle is solved. That comes only once, whatever happens later, with all
   * there is to keep about the attempt, apart from the puzzle.
   */
  onresult: (made: Omit<AttemptMade, 'puzzle'>) => void;
}

/**
 * Somebody at a puzzle. The attempt says what comes next, and this sees to it that it happens: after
 * a pause, or once the engine has found something.
 */
export class Solving {
  private pause: number | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private asked: { question: Question; nobodyWaits: AbortController } | undefined;
  /** When it became the player's turn for the first time. */
  private began: number | undefined;
  /** Since when the player has been looking at something else. */
  private away: number | undefined;

  constructor(
    private current: Attempt,
    private readonly engine: Engine,
    private readonly listeners: Listeners,
  ) {}

  get attempt(): Attempt {
    return this.current;
  }

  /** From now on it goes on by itself, until `end`. */
  start(): void {
    this.follow();
  }

  end(): void {
    clearInterval(this.timer);
    this.asked?.nobodyWaits.abort();
  }

  play(move: NormalMove): void {
    this.change(this.current.play(move), true);
  }

  hint(): void {
    this.change(this.current.hint(), true);
  }

  reveal(): void {
    this.change(this.current.reveal(), true);
  }

  replay(): void {
    this.change(this.current.replay(), true);
  }

  /** The opponent does not wait for a player who browses, so that begins no new pause. */
  browse(line: Line): void {
    this.change(this.current.browse(line));
  }

  /** The player draws something on the board. */
  draw(): void {
    this.change(this.current.stop());
  }

  /** The player looks at something else, and the puzzle waits. That time does not count. */
  leave(): void {
    this.away = performance.now();
    this.follow();
  }

  comeBack(): void {
    if (this.began !== undefined) this.began += performance.now() - this.away!;
    this.away = undefined;
    this.follow();
  }

  private change(next: Attempt, isNew = false): void {
    if (next === this.current) return;
    const { solved } = this.current;
    this.current = next;
    this.listeners.onchange(next);
    if (solved === undefined && next.solved !== undefined) {
      this.listeners.onresult({
        solved: next.solved,
        duration: Math.round(performance.now() - this.began!),
        ...(next.wrongMove && { wrongMove: next.wrongMove }),
      });
    }
    this.follow(isNew);
  }

  /** Waits for whatever the attempt is waiting for. A pause that is still the same goes on. */
  private follow(isNew = false): void {
    if (this.current.phase === 'player') this.began ??= performance.now();
    const pause = this.away === undefined ? this.nextPause() : undefined;
    if (isNew || pause !== this.pause) {
      clearInterval(this.timer);
      this.pause = pause;
      if (pause !== undefined) {
        this.timer = setInterval(() => this.change(this.current.proceed()), pause);
      }
    }
    const { question } = this.current;
    if (question !== this.asked?.question) {
      this.asked?.nobodyWaits.abort();
      this.asked = question && this.ask(question);
    }
  }

  private nextPause(): number | undefined {
    const { isWithoutAnswer, pause, phase } = this.current;
    if (!isWithoutAnswer || isWorthTheWait()) return pauses[pause];
    // It would wait in vain. But what is on the board stays there as long as at any other time.
    return pause === phase ? 0 : pauses[phase];
  }

  private ask(question: Question) {
    const nobodyWaits = new AbortController();
    void askAbout(question, this.engine, nobodyWaits.signal, (answer) =>
      this.change(this.current.answer(answer)),
    );
    return { question, nobodyWaits };
  }
}
