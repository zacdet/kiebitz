import type { NormalMove } from 'chessops/types';
import { blunderOf } from '../blunder/blunder';
import type { Examined, Question } from '../blunder/examine';
import type { Line } from '../board/line';
import type { ComparingEngine, SharedEngine } from '../engine/engine';
import { writeMove } from '../engine/uci';
import { PATIENCE } from '../why/ask';
import { askInGame, type Look } from '../why/game';
import { keptWhy } from '../why/kinds';
import { Evaluating } from './evaluation';
import type { Game } from './game';
import { Halting } from './halting';
import { moveOf, opponentWith } from './opponents';

/** How long the opponent takes for a move at least, in milliseconds. */
const PAUSE = 600;

/** What the player can do at a halt, besides playing another move. */
export type HaltChoice = 'hint' | 'reveal' | 'playBest' | 'stay';

/** What there is to see. */
export interface Scene {
  game: Game;
  /** The opponent cannot move, because the engine does not work. */
  isStuck: boolean;
  /** Whether there is a move that the player could take back now. */
  canTakeBack: boolean;
  /** Since the game has stopped after a blunder: what the board shows of that. */
  halt?: Halting;
}

/**
 * Somebody at a game. The game says whose turn it is, and this sees to it that the opponent moves
 * then, or that the game stops after a blunder. Whenever nobody waits for the engine, it finds out
 * how good the moves of the player were.
 */
export class Playing {
  /** What the opponent and the engine do at the moment. */
  private working: AbortController | undefined;
  private readonly evaluating = new Evaluating();
  /** Since when somebody has been thinking about the next move, or looking at it again. */
  private since = 0;
  /** How long they have thought about it before that, in milliseconds. */
  private before = 0;
  private isStuck = false;
  /** It is still open whether the game stops after the last move, even if that has ended it. */
  private isChecking = false;
  private halt: { halting: Halting; look: Look } | undefined;
  /** The player stays with the blunder at the end of this line. */
  private stays: Line | undefined;
  /** The board goes on by itself then. */
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private current: Game,
    private readonly engine: SharedEngine,
    private readonly onchange: (scene: Scene) => void,
  ) {}

  get game(): Game {
    return this.current;
  }

  /** From now on the opponent moves by itself, until `leave`. */
  start(): void {
    this.since = performance.now();
    this.proceed();
  }

  /** The player looks at something else, and the game waits for `start`. That time does not count. */
  leave(): void {
    this.before = this.duration;
    this.stop();
  }

  /** At a halt, this is what the player does instead. */
  play(move: NormalMove): void {
    if (this.halt ? this.halt.halting.canMove : this.current.turn === 'player') this.go(move);
  }

  /**
   * At a halt, the board first goes back to the position before the blunder. From there on, the move
   * before that is the last one.
   */
  takeBack(): void {
    const halting = this.halt?.halting;
    if (halting && !halting.canMove) return this.turnTo(halting.goBack());
    this.change((game) => (halting ? game.takeBack() : game).takeBack());
  }

  resign(): void {
    this.change((game) => game.resign());
  }

  /** At a halt, the player wants to know which piece has to move. */
  hint(): void {
    if (!this.halt?.halting.choices.hint) return;
    this.current = this.current.note({ kind: 'hint' });
    this.turnTo(this.halt.halting.hint());
  }

  /** At a halt, the player wants to see the best move. */
  reveal(): void {
    if (!this.halt?.halting.choices.solution) return;
    this.current = this.current.note({ kind: 'solution' });
    this.turnTo(this.halt.halting.reveal());
  }

  /** The player goes on with the best move, once they have seen it. */
  playBest(): void {
    if (this.halt && !this.halt.halting.choices.solution) this.go(this.halt.halting.best);
  }

  /** The player goes on with the blunder. */
  stay(): void {
    if (!this.halt) return;
    this.stays = this.current.line;
    this.goOnWith(this.settled.finish());
  }

  /** The opponent tries once more to move, after it could not. */
  retry(): void {
    this.proceed();
  }

  private get duration(): number {
    return Math.round(this.before + performance.now() - this.since);
  }

  /** Whoever has the turn makes a move. At a halt, it is the player, instead of the blunder. */
  private go(move: NormalMove): void {
    const { duration, current } = this;
    // Whoever plays the blunder once more has not played anything else. The game stops there again.
    if (this.halt && isLastMove(current.line, move)) return this.goOnWith(current);
    this.change((game) => {
      const before = this.halt ? game.takeBack() : game;
      const next = before.play(move, duration);
      return next === before ? game : next;
    });
  }

  private change(step: (game: Game) => Game): void {
    const { settled } = this;
    const next = step(settled);
    if (next !== settled) this.goOnWith(next);
  }

  /** Something else is on the board, and somebody begins to think about it. */
  private goOnWith(next: Game): void {
    this.current = this.evaluating.record(next);
    this.halt = undefined;
    this.beginToThink();
    this.proceed();
  }

  /** Whatever comes next without the player begins, and what was going on before is over. */
  private proceed(): void {
    this.isStuck = false;
    this.isChecking = !this.halt && this.mayHalt;
    this.show();
    this.stop();
    const { signal } = (this.working = new AbortController());
    void this.follow(signal);
  }

  private beginToThink(): void {
    this.before = 0;
    this.since = performance.now();
  }

  private show(): void {
    const { current, halt, isStuck } = this;
    const canTakeBack = halt
      ? !halt.halting.canMove || current.takeBack().canTakeBack
      : current.canTakeBack;
    const scene = { game: current, isStuck, canTakeBack };
    this.onchange(halt ? { ...scene, halt: halt.halting } : scene);
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.working?.abort();
  }

  private async follow(signal: AbortSignal): Promise<void> {
    if (this.isChecking) {
      const examined = await inTime(PATIENCE, signal, (signal) => this.check(signal));
      if (signal.aborted) return;
      this.isChecking = false;
      if (examined?.checked.isBlunder) this.stopAt(examined);
      else this.current = this.current.finish();
      this.show();
    }
    if (this.halt) return this.explain(signal);
    if (this.current.turn === 'opponent') void this.think(signal);
    void this.evaluate(signal);
  }

  private async think(signal: AbortSignal): Promise<void> {
    const { beginning, line } = this.current;
    // In a game that was played elsewhere, nobody moves here.
    if (!beginning.opponent) return;
    const opponent = opponentWith(beginning.opponent.number);
    const [move] = await Promise.all([
      moveOf(opponent, line, beginning.lot, this.engine, signal),
      new Promise((done) => setTimeout(done, this.since + PAUSE - performance.now())),
    ]);
    if (signal.aborted) return;
    if (move) return this.go(move);
    this.isStuck = true;
    this.show();
  }

  /** The engine looks at whatever is still open, if nobody waits for something else. */
  private async evaluate(signal: AbortSignal): Promise<void> {
    for (;;) {
      const question = this.evaluating.next(this.current);
      if (!question || !(await this.ask(question, this.engine.inBackground, signal))) return;
    }
  }

  /** The game learns what the engine finds there. Returns whether it has found anything in time. */
  private async ask(
    question: Question,
    engine: ComparingEngine,
    signal: AbortSignal,
  ): Promise<boolean> {
    const [finding] = await engine.bestMoves(question.ask, 1, question.nodes, signal);
    if (signal.aborted || !finding) return false;
    const next = this.evaluating.learn(question, finding, this.current);
    if (next !== this.current) {
      this.current = next;
      this.show();
    }
    return true;
  }

  /** Whether the game could stop after the last move. The player may already stay with it. */
  private get mayHalt(): boolean {
    const { line, mayHalt } = this.current;
    return mayHalt && line !== this.stays;
  }

  /** The engine looks at the last move while the player waits, until it is clear how good it was. */
  private async check(signal: AbortSignal): Promise<Examined | undefined> {
    for (;;) {
      const examined = this.evaluating.examine(this.current);
      if (!('ask' in examined)) return examined;
      if (!(await this.ask(examined, this.engine, signal))) return undefined;
    }
  }

  /** The last move was a blunder, and the opponent does not answer it. */
  private stopAt({ look }: Examined): void {
    const { line, halt } = this.current.own.at(-1)!;
    const halting = Halting.at(blunderOf(line, look, this.evaluating.knownIn(this.current)));
    // Somebody comes back to it, and it already says why.
    this.halt = { look, halting: halt ? halting.decide(keptWhy(halt) ?? {}) : halting };
  }

  /** The board shows what follows the blunder, and the engine finds out why it was wrong. */
  private async explain(signal: AbortSignal): Promise<void> {
    this.wait();
    const { halting, look } = this.halt!;
    if (halting.isDecided) return;
    const { line } = this.current.own.at(-1)!;
    const why = await askInGame(line, this.engine, { first: look, signal });
    if (signal.aborted) return;
    const { pause } = this.halt!.halting;
    this.halt!.halting = this.halt!.halting.decide(why ?? {});
    this.current = this.settled;
    this.show();
    // If the board has waited for that, there is something to read now. Any other pause goes on.
    if (this.halt!.halting.pause !== pause) this.wait();
  }

  /** The game with what it says about the blunder, once nothing of that changes any more. */
  private get settled(): Game {
    const { current, halt } = this;
    return halt && !current.own.at(-1)!.halt ? current.note(halt.halting.entry) : current;
  }

  /** The board shows something else about the blunder. */
  private turnTo(next: Halting): void {
    if (next.canMove && !this.halt!.halting.canMove) this.beginToThink();
    this.halt!.halting = next;
    this.show();
    this.wait();
  }

  private wait(): void {
    clearTimeout(this.timer);
    const { pause } = this.halt!.halting;
    if (pause === undefined) return;
    this.timer = setTimeout(() => this.turnTo(this.halt!.halting.proceed()), pause);
  }
}

/** Whether this is the move that has led to the end of the line. */
function isLastMove(line: Line, move: NormalMove): boolean {
  const { position } = line.back();
  return writeMove(position, move) === writeMove(position, line.lastMove!);
}

/** What comes out of it, or nothing if that takes longer than so many milliseconds. */
async function inTime<Result>(
  time: number,
  signal: AbortSignal,
  run: (signal: AbortSignal) => Promise<Result>,
): Promise<Result | undefined> {
  const limit = new AbortController();
  const giveUp = () => limit.abort();
  const timer = setTimeout(giveUp, time);
  signal.addEventListener('abort', giveUp);
  const result = await run(limit.signal);
  clearTimeout(timer);
  return limit.signal.aborted ? undefined : result;
}
