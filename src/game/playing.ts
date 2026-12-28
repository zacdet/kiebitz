import type { NormalMove } from 'chessops/types';
import type { ComparingEngine } from '../engine/engine';
import type { Game } from './game';
import { moveOf, opponentWith } from './opponents';

/** How long the opponent takes for a move at least, in milliseconds. */
const PAUSE = 600;

/** What there is to see. */
export interface Scene {
  game: Game;
  /** The opponent cannot move, because the engine does not work. */
  isStuck: boolean;
}

/**
 * Somebody at a game. The game says whose turn it is, and this sees to it that the opponent moves
 * then. As long as it is the turn of the player, it does nothing at all.
 */
export class Playing {
  private thinking: AbortController | undefined;
  /** Since when somebody has been thinking about the next move, or looking at it again. */
  private since = 0;
  /** How long they have thought about it before that, in milliseconds. */
  private before = 0;

  constructor(
    private current: Game,
    private readonly engine: ComparingEngine,
    private readonly onchange: (scene: Scene) => void,
  ) {}

  get game(): Game {
    return this.current;
  }

  /** From now on the opponent moves by itself, until `leave`. */
  start(): void {
    this.since = performance.now();
    this.retry();
  }

  /** The player looks at something else, and the game waits for `start`. That time does not count. */
  leave(): void {
    this.before = this.duration;
    this.thinking?.abort();
  }

  play(move: NormalMove): void {
    if (this.current.turn === 'player') this.change(this.current.play(move, this.duration));
  }

  takeBack(): void {
    this.change(this.current.takeBack());
  }

  resign(): void {
    this.change(this.current.resign());
  }

  /** The opponent tries once more to move, after it could not. */
  retry(): void {
    this.onchange({ game: this.current, isStuck: false });
    this.follow();
  }

  private get duration(): number {
    return Math.round(this.before + performance.now() - this.since);
  }

  private change(next: Game): void {
    if (next === this.current) return;
    this.current = next;
    this.before = 0;
    this.since = performance.now();
    this.onchange({ game: next, isStuck: false });
    this.follow();
  }

  /** If it is the turn of the opponent, it begins to think. Whatever it thought about is over. */
  private follow(): void {
    this.thinking?.abort();
    if (this.current.turn === 'opponent') void this.think((this.thinking = new AbortController()));
  }

  private async think({ signal }: AbortController): Promise<void> {
    const { beginning, line } = this.current;
    const opponent = opponentWith(beginning.opponent.number);
    const [move] = await Promise.all([
      moveOf(opponent, line, beginning.lot, this.engine, signal),
      new Promise((done) => setTimeout(done, PAUSE)),
    ]);
    if (signal.aborted) return;
    if (move) this.change(this.current.play(move, this.duration));
    else this.onchange({ game: this.current, isStuck: true });
  }
}
