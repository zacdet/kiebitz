import { makeUci, moveEquals } from 'chessops/util';
import type { Blunder } from '../blunder/blunder';
import { examine, GLANCE, type Known, type Question } from '../blunder/examine';
import { Line } from '../board/line';
import {
  NODES,
  type ComparingEngine,
  type Engine,
  type Finding,
  type SharedEngine,
} from '../engine/engine';
import { blundersOf } from '../game/blunders';
import { endOnBoard } from '../game/end';
import { evaluationsOf, keyOf, knownIn } from '../game/evaluation';
import type { Game } from '../game/game';
import { askInGame, type WhyBlunder } from '../why/game';
import { isSuspicious, review, type Found, type Review } from './review';

/** What there is to see of a review. */
export interface Scene {
  /** The game with everything about it that is to be kept. */
  game: Game;
  review: Review;
  /** All blunders of the player, in the order in which they have made them. */
  blunders: OwnBlunder[];
  /** The engine is still looking at the game. */
  isBusy: boolean;
  /** The engine does not work. */
  hasFailed: boolean;
}

export interface OwnBlunder extends Blunder {
  /** All moves up to it. That tells it from every other one. */
  id: string;
  /** The game with this blunder on the board, or if it was taken back, before it went another way. */
  at: Line;
  /** The player has taken it back, so it does not count anywhere else. */
  isTakenBack: boolean;
  /** Why it was wrong. As long as it is not there, nobody has found out. */
  why?: WhyBlunder;
}

/**
 * Somebody looks at a game that is over. The engine finds out whatever nobody knows about it yet, and
 * all of that belongs to the game from then on. So the next time, everything is there at once.
 */
export class Reviewing {
  private readonly working = new AbortController();
  private isBusy = true;
  private hasFailed = false;
  private recorded: Known;
  /** What the engine has found, but what is not among the entries of the game so far. */
  private readonly loose = new Map<string, Question & { finding: Finding }>();
  /** Why blunders were wrong, by all moves up to them. */
  private readonly reasons = new Map<string, WhyBlunder>();
  /** The engine is looking for these at the moment. */
  private readonly explaining = new Map<string, Promise<boolean>>();

  constructor(
    private game: Game,
    private readonly engine: SharedEngine,
    private readonly onchange: (scene: Scene) => void,
  ) {
    this.recorded = knownIn(game.entries);
  }

  /** The engine works from now on, until `leave` or until nothing is open any more. */
  start(): void {
    this.show();
    void this.work(this.working.signal);
  }

  /** The player looks at something else. What the engine has found by then stays. */
  leave(): void {
    this.working.abort();
    this.isBusy = false;
    this.keep();
    this.show();
  }

  /** The player looks at this blunder. Now they wait for the reason, so it comes first. */
  explain({ line, why }: OwnBlunder): void {
    if (!why) void this.findReason(line, this.engine, this.working.signal);
  }

  private async work(signal: AbortSignal): Promise<void> {
    const isDone = await this.lookAtAll(signal);
    if (signal.aborted) return;
    this.isBusy = false;
    this.hasFailed = !isDone;
    this.keep();
    this.show();
  }

  /** Returns whether nothing is open any more. */
  private async lookAtAll(signal: AbortSignal): Promise<boolean> {
    const { inBackground } = this.engine;
    for (let question = this.next(); question; question = this.next()) {
      if (!(await this.look(question, inBackground, signal))) return false;
      this.show();
    }
    for (const { line, why } of this.blunders) {
      if (!why && !(await this.findReason(line, inBackground, signal))) return false;
    }
    return true;
  }

  /**
   * What the engine has to look at next: every position in the game once, then longer at whatever
   * looks wrong. Whether that is a blunder of the player also depends on how strong they are, and on
   * moves that they have taken back. What only takes a glance comes first.
   */
  private next(): Question | undefined {
    const { game, known } = this;
    const found = longestOf(known);
    const last = game.line.last();
    const lines = Array.from({ length: last.ply + 1 }, (_, ply) => last.at(ply));
    if (endOnBoard(last)) lines.pop();
    const open: Question[] = lines
      .filter((line) => !found(line))
      .map((ask) => ({ ask, nodes: GLANCE }));
    for (const { line } of game.own) {
      const examined = examine(line, game.beginning.strength, known);
      if ('ask' in examined) open.push(examined);
    }
    const wrong = new Set(
      lines.concat(last).flatMap((move) => {
        return isSuspicious(move, found) ? [move.ply - 1, move.ply] : [];
      }),
    );
    open.push(
      ...lines
        .filter((line) => wrong.has(line.ply) && !known(line, NODES))
        .map((ask) => ({ ask, nodes: NODES })),
    );
    return open.find(({ nodes }) => nodes === GLANCE) ?? open[0];
  }

  /** Returns whether anybody knows by now why this blunder was wrong. */
  private findReason(line: Line, engine: ComparingEngine, signal: AbortSignal): Promise<boolean> {
    const moves = movesUpTo(line);
    let finding = this.explaining.get(moves);
    if (!finding) this.explaining.set(moves, (finding = this.ask(line, engine, signal)));
    return finding;
  }

  private async ask(line: Line, engine: ComparingEngine, signal: AbortSignal): Promise<boolean> {
    const examined = examine(line, this.game.beginning.strength, this.known);
    if ('ask' in examined) return false;
    const asking: Engine = {
      search: (position, nodes) => this.look({ ask: Line.from(position), nodes }, engine, signal),
    };
    const why = await askInGame(line, asking, { first: examined.look, signal });
    if (!why || signal.aborted) return false;
    const { lost, missed } = why;
    this.reasons.set(movesUpTo(line), { lost, missed });
    this.show();
    return true;
  }

  /** What the engine finds there, unless somebody knows already. */
  private async look(
    question: Question,
    engine: ComparingEngine,
    signal: AbortSignal,
  ): Promise<Finding | undefined> {
    const { ask, nodes } = question;
    const known = this.known(ask, nodes);
    if (known) return known;
    const [finding] = await engine.bestMoves(ask, 1, nodes, signal);
    if (signal.aborted || !finding) return undefined;
    // An entry is about one number of positions. So what came before is complete now.
    const [other] = this.loose.values();
    if (other && other.nodes !== nodes) this.keep();
    this.loose.set(keyOf(ask, nodes), { ...question, finding });
    return finding;
  }

  private readonly known: Known = (line, nodes) =>
    this.loose.get(keyOf(line, nodes))?.finding ?? this.recorded(line, nodes);

  /** What the engine has found becomes a part of the game. */
  private keep(): void {
    if (this.loose.size === 0) return;
    for (const entry of evaluationsOf(this.loose.values())) this.game = this.game.note(entry);
    this.recorded = knownIn(this.game.entries);
    this.loose.clear();
  }

  private get blunders(): OwnBlunder[] {
    const { game, known, reasons } = this;
    const all = new Map<string, OwnBlunder>();
    for (const { lost, missed, ...blunder } of blundersOf(game, known)) {
      const { line } = blunder;
      const id = movesUpTo(line);
      const at = lastShared(game.line, line);
      const why = lost || missed ? { lost, missed } : reasons.get(id);
      all.set(id, { ...blunder, id, at, isTakenBack: at.ply < line.ply, ...(why && { why }) });
    }
    return [...all.values()];
  }

  private show(): void {
    const { blunders, game, hasFailed, isBusy, known } = this;
    this.onchange({
      game,
      review: review(game.line, longestOf(known)),
      blunders,
      isBusy,
      hasFailed,
    });
  }
}

/**
 * What is known about a position after the longest look at it. For the reason of a blunder, the engine
 * takes one that is even longer. But if that one counted here, the counters would change once more.
 */
export const longestOf =
  (known: Known): Found =>
  (line) =>
    known(line, NODES) ?? known(line, GLANCE);

/** The game at the last position that comes up in this line as well, as far as that is played. */
function lastShared(game: Line, line: Line): Line {
  const { rest } = game.first();
  const others = line.first().rest.slice(0, line.ply);
  const parting = others.findIndex((move, i) => !rest[i] || !moveEquals(rest[i], move));
  return game.at(parting < 0 ? line.ply : parting);
}

const movesUpTo = (line: Line): string =>
  line.first().rest.slice(0, line.ply).map(makeUci).join(' ');
