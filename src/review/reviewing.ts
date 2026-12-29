import { makeUci, moveEquals } from 'chessops/util';
import type { Blunder } from '../blunder/blunder';
import { examine, GLANCE, longestOf, type Known, type Question } from '../blunder/examine';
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
import type { Evaluation } from '../game/entry';
import { evaluationsOf, keyOf, knownIn } from '../game/evaluation';
import type { Game, OwnMove } from '../game/game';
import { byTimer, type Rest } from '../progress/rests';
import { askInGame, type WhyBlunder } from '../why/game';
import { keptWhy } from '../why/kinds';
import { isSuspicious, review, type Review } from './review';

/**
 * After so many positions, the review unloads the engine, and it starts anew. Otherwise WebKit comes
 * to translate its largest function a second time, and that takes up to 90 MB for a moment. On the
 * fast cores of a Mac as on the slow ones, that never happened before 30 million.
 */
const STRETCH = 20_000_000;

/** Many short searches bring that nearer as well. So each of them counts as so many positions more. */
const START = 250_000;

/**
 * So long, in milliseconds, WebKit takes to clear up what the engine or the page before this one has
 * left behind, and as long to translate most of the engine once that is loaded.
 */
const REST = 1000;

/** What there is to see of a review. */
export interface Scene {
  review: Review;
  /** All blunders of the player, in the order in which they have made them. */
  blunders: OwnBlunder[];
  /** The engine has looked at everything, so no number and no blunder changes any more. */
  isComplete: boolean;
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
  /** The game has stopped there. */
  hasStopped?: boolean;
  /** Why it was wrong. As long as it is not there, nobody has found out. */
  why?: WhyBlunder;
}

/**
 * Somebody looks at a game that is over. The engine finds out whatever nobody knows about it yet, and
 * all of that belongs to the game from then on. So the next time, everything is there at once.
 */
export class Reviewing {
  private readonly working = new AbortController();
  private isComplete = false;
  private hasFailed = false;
  private recorded: Known;
  /** What the engine has found, but what is not among the entries of the game so far. */
  private readonly loose = new Map<string, Question & { finding: Finding }>();
  /** Why blunders were wrong, by all moves up to them. */
  private readonly reasons = new Map<string, WhyBlunder>();
  /** The engine is looking for these at the moment. */
  private readonly explaining = new Map<string, Promise<boolean>>();
  /** What is clear about every move of the player, also about those that they have taken back. */
  private readonly own: ReturnType<typeof checking>[];
  /** How many positions the engine has looked at since it started. Before the review, nobody knows. */
  private worked = Infinity;
  /** Over as soon as the engine can work again. */
  private starting: Promise<void> = Promise.resolve();

  constructor(
    private game: Game,
    private readonly engine: SharedEngine,
    private readonly onchange: (scene: Scene) => void,
    /** Keeps what belongs to the game from now on. */
    private readonly onfound: (entries: Evaluation[]) => void,
    private readonly rest: Rest = byTimer,
  ) {
    this.recorded = knownIn(game.entries);
    this.own = game.own.map((move) => checking(game, move));
  }

  /** The engine works from now on, until `leave` or until nothing is open any more. */
  start(): void {
    this.show();
    void this.work(this.working.signal);
  }

  /** The player looks at something else. What the engine has found by then stays. */
  leave(): void {
    this.working.abort();
    this.keep();
  }

  /** The player looks at this blunder. Now they wait for the reason, so it comes first. */
  explain(blunder: OwnBlunder): void {
    if (!blunder.why) void this.findReason(blunder, this.engine, this.working.signal);
  }

  private async work(signal: AbortSignal): Promise<void> {
    this.isComplete = await this.lookAtAll(signal);
    if (signal.aborted) return;
    this.keep();
    this.show();
    // Nobody has to wait for these. If a player wants to know one, it comes first.
    this.hasFailed = !this.isComplete || !(await this.findReasons(signal));
    if (signal.aborted) return;
    this.keep();
    this.show();
    // From now on, nobody needs it here.
    if (this.worked < Infinity) this.engine.unload();
  }

  /** Returns whether everything is clear by now, apart from the reasons. */
  private async lookAtAll(signal: AbortSignal): Promise<boolean> {
    for (let question = this.next(); question; question = this.next()) {
      if (!(await this.look(question, this.engine.inBackground, signal))) return false;
      this.show();
    }
    return true;
  }

  /** Returns whether anybody knows by now why each of the blunders was wrong. */
  private async findReasons(signal: AbortSignal): Promise<boolean> {
    const { inBackground } = this.engine;
    for (const blunder of this.blunders) {
      if (!blunder.why && !(await this.findReason(blunder, inBackground, signal))) return false;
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
    const lines = last.steps();
    if (endOnBoard(last)) lines.pop();
    const open: Question[] = lines
      .filter((line) => !found(line))
      .map((ask) => ({ ask, nodes: GLANCE }));
    open.push(...this.own.flatMap((move) => move(known).open));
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
  private findReason(
    blunder: OwnBlunder,
    engine: ComparingEngine,
    signal: AbortSignal,
  ): Promise<boolean> {
    const { id } = blunder;
    let finding = this.explaining.get(id);
    if (!finding) this.explaining.set(id, (finding = this.ask(blunder, engine, signal)));
    return finding;
  }

  private async ask(
    { hasStopped, id, line }: OwnBlunder,
    engine: ComparingEngine,
    signal: AbortSignal,
  ): Promise<boolean> {
    const examined = examine(line, this.game.beginning.strength, this.known);
    if ('ask' in examined) return false;
    const asking: Engine = {
      search: (position, nodes) => this.look({ ask: Line.from(position), nodes }, engine, signal),
    };
    const why = await askInGame(line, asking, { first: examined.look, hasStopped, signal });
    if (!why || signal.aborted) return false;
    const { lost, missed } = why;
    this.reasons.set(id, { lost, missed });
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
    // There is only time to start it anew while nobody waits for what it finds.
    if (engine !== this.engine && this.worked + START + nodes > STRETCH) {
      this.worked = 0;
      this.starting = this.startAnew(signal);
    }
    await this.starting;
    this.worked += START + nodes;
    const [finding] = await engine.bestMoves(ask, 1, nodes, signal);
    if (signal.aborted || !finding) return undefined;
    // An entry is about one number of positions. So what came before is complete now.
    const [other] = this.loose.values();
    if (other && other.nodes !== nodes) this.keep();
    this.loose.set(keyOf(ask, nodes), { ...question, finding });
    return finding;
  }

  /** Whatever takes much memory for a moment has to happen one after the other. */
  private async startAnew(signal: AbortSignal): Promise<void> {
    this.engine.unload();
    await this.rest(REST);
    // At a single position there is nothing to find. This only loads the engine.
    const { bestMoves } = this.engine.inBackground;
    const [anything] = await bestMoves(this.game.line.first(), 1, 1, signal);
    if (anything) await this.rest(REST);
  }

  private readonly known: Known = (line, nodes) =>
    this.loose.get(keyOf(line, nodes))?.finding ?? this.recorded(line, nodes);

  /** What the engine has found becomes a part of the game. */
  private keep(): void {
    if (this.loose.size === 0) return;
    const entries = evaluationsOf(this.loose.values());
    for (const entry of entries) this.game = this.game.note(entry);
    this.recorded = knownIn(this.game.entries);
    this.loose.clear();
    this.onfound(entries);
  }

  private get blunders(): OwnBlunder[] {
    const { game, known, own, reasons } = this;
    const all = new Map<string, OwnBlunder>();
    for (const { lost, missed, ...blunder } of own.flatMap((move) => move(known).blunders)) {
      const { line } = blunder;
      const id = movesUpTo(line);
      const at = lastShared(game.line, line);
      const why = keptWhy({ lost, missed }) ?? reasons.get(id);
      all.set(id, { ...blunder, id, at, isTakenBack: at.ply < line.ply, ...(why && { why }) });
    }
    return [...all.values()];
  }

  private show(): void {
    const { blunders, game, hasFailed, isComplete, known } = this;
    const found = longestOf(known);
    this.onchange({ review: review(game.line, found), blunders, isComplete, hasFailed });
  }
}

/** Says about a move of the player what the engine still has to look at, or whether it is a blunder. */
const checking = ({ beginning }: Game, move: OwnMove) =>
  unlessChanged((known) => {
    const examined = examine(move.line, beginning.strength, known);
    return {
      open: 'ask' in examined ? [examined] : [],
      blunders: blundersOf({ beginning, own: [move] }, known),
    };
  });

/**
 * Works something out again only if the engine has found anything else by now about the positions that
 * matter for it. After every search, there is something new about a single move at most. To go through
 * all of them each time leaves more behind than WebKit clears away.
 */
function unlessChanged<T>(work: (known: Known) => T): (known: Known) => T {
  let last: { asked: [line: Line, nodes: number, finding?: Finding][]; result: T } | undefined;
  return (known) => {
    if (!last?.asked.every(([line, nodes, finding]) => known(line, nodes) === finding)) {
      const asked: NonNullable<typeof last>['asked'] = [];
      const result = work((line, nodes) => {
        const finding = known(line, nodes);
        asked.push([line, nodes, finding]);
        return finding;
      });
      last = { asked, result };
    }
    return last.result;
  };
}

/** The game at the last position that comes up in this line as well, as far as that is played. */
function lastShared(game: Line, line: Line): Line {
  const { rest } = game.first();
  const others = line.first().rest.slice(0, line.ply);
  const parting = others.findIndex((move, i) => !rest[i] || !moveEquals(rest[i], move));
  return game.at(parting < 0 ? line.ply : parting);
}

const movesUpTo = (line: Line): string =>
  line.first().rest.slice(0, line.ply).map(makeUci).join(' ');
