import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { SquareSet } from 'chessops/squareSet';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import { Line } from '../board/line';
import { START } from './anew';
import type { ComparingEngine, Finding, SharedEngine } from './engine';
import { writeMove } from './uci';

/** A program that speaks UCI, the language of chess engines, line by line. */
export interface Connection {
  send(command: string): void;
  close(): void;
}

/** Starts the program. It reports every line it says, and if it breaks down. */
export type Connect = (onoutput: (line: string) => void, onfailure: () => void) => Connection;

/** A search that is not over yet. */
interface Search {
  position: Chess | Line;
  count: number;
  nodes: number;
  signal?: AbortSignal;
  /** How many half-moves it looks ahead at most. */
  depth?: number;
  /** Nobody waits for it. */
  inBackground: boolean;
  tell: (findings: Finding[]) => void;
}

export class Stockfish implements SharedEngine {
  readonly inBackground: ComparingEngine = {
    search: async (position, nodes, signal) =>
      (await this.inBackground.bestMoves(position, 1, nodes, signal))[0],
    bestMoves: (position, count, nodes, signal, depth) =>
      this.queue({ position, count, nodes, signal, depth, inBackground: true }),
  };

  hasToLoad = true;
  worked = 0;
  /** There is none before the first search, nor after it broke down or was unloaded. */
  private program: Connection | undefined;
  /** How many moves the program looks for. */
  private count = 1;
  /** What the running search does with a line, if the program breaks down, and if it is unloaded. */
  private hear: (line: string) => void = () => {};
  private giveUp: () => void = () => {};
  private beginAnew: () => void = () => {};
  /** All searches that are not over yet, in the order in which they came. */
  private readonly searches: Search[] = [];
  private running: Search | undefined;

  constructor(private readonly connect: Connect) {}

  async search(position: Chess, nodes: number, signal?: AbortSignal): Promise<Finding | undefined> {
    const [best] = await this.bestMoves(position, 1, nodes, signal);
    return best;
  }

  bestMoves(
    position: Chess | Line,
    count: number,
    nodes: number,
    signal?: AbortSignal,
    depth?: number,
  ): Promise<Finding[]> {
    return this.queue({ position, count, nodes, signal, depth, inBackground: false });
  }

  unload(): void {
    this.close();
    this.beginAnew();
  }

  private queue(search: Omit<Search, 'tell'>): Promise<Finding[]> {
    return new Promise((tell) => {
      this.searches.push({ ...search, tell });
      if (!this.running) void this.work();
      else if (this.running !== this.next()) this.program?.send('stop');
    });
  }

  /** Whatever somebody waits for comes first. */
  private next(): Search | undefined {
    return this.searches.find(({ inBackground }) => !inBackground) ?? this.searches[0];
  }

  private async work(): Promise<void> {
    while ((this.running = this.next())) {
      const search = this.running;
      const findings = await this.run(search);
      // It had to stop for another one, or the program was unloaded in the middle of it.
      if (!findings || search !== this.next()) continue;
      this.searches.splice(this.searches.indexOf(search), 1);
      search.tell(findings);
    }
  }

  /** Returns nothing if the search has to begin anew. */
  private async run(search: Search): Promise<Finding[] | undefined> {
    const { position: asked, count, nodes, signal, depth } = search;
    const line = asked instanceof Line ? asked : Line.from(asked);
    const { position } = line;
    if (signal?.aborted || position.isEnd()) return [];
    const program = (this.program ??= this.start());
    if (!program) return [];
    // It still says `bestmove` then. Until it does, it must not get another position.
    const stop = () => program.send('stop');
    signal?.addEventListener('abort', stop);
    const wanted = Math.min(count, numberOfMoves(position));
    const findings = await new Promise<Finding[] | undefined>((done) => {
      // It goes one half-move deeper with every round, and has a line for every move then.
      const rounds: Judgement[][] = [];
      let looked = 0;
      // When it has seen enough positions, it says once more how far it has got. With one move, that
      // is good enough: every round begins with the best one so far. With several, some of them may
      // not have had their turn in this round, and nothing else shows that.
      const isOver = ([first]: Judgement[]) => wanted === 1 || first!.nodes < nodes;
      this.hear = (line) => {
        const judgement = read(line);
        if (judgement) looked = judgement.nodes;
        if (judgement?.place === 1) rounds.push([]);
        if (judgement) rounds.at(-1)!.push(judgement);
        if (line.startsWith('bestmove')) {
          this.hasToLoad = false;
          this.worked += START + looked;
          const isGood = (round: Judgement[]) =>
            round.length === wanted && isOver(round) && isSettled(round);
          done(rounds.findLast(isGood) ?? []);
        }
      };
      this.giveUp = () => done([]);
      // At a single position there is nothing to find. That was only there to load the program, and
      // whoever unloads it does not need it.
      this.beginAnew = () => done(nodes > 1 ? undefined : []);
      if (wanted !== this.count) program.send(`setoption name MultiPV value ${wanted}`);
      this.count = wanted;
      // Without this, what it knows from the search before would change what it finds.
      program.send('ucinewgame');
      program.send(`position fen ${written(line)}`);
      program.send(depth ? `go depth ${depth} nodes ${nodes}` : `go nodes ${nodes}`);
    });
    signal?.removeEventListener('abort', stop);
    return signal?.aborted ? [] : findings?.map(({ score, moves }) => ({ score, moves }));
  }

  private start(): Connection | undefined {
    let program: Connection | undefined;
    // Whatever comes after its end does not concern the one that follows.
    const isClosed = () => !program || program !== this.program;
    const breakDown = () => {
      if (isClosed()) return;
      this.close();
      this.giveUp();
    };
    const hear = (line: string) => {
      if (line.includes('CRITICAL ERROR')) breakDown();
      else if (!isClosed()) this.hear(line);
    };
    try {
      program = this.connect(hear, breakDown);
    } catch {
      return undefined;
    }
    this.count = 1;
    program.send('uci');
    program.send('setoption name Hash value 16');
    return program;
  }

  private close(): void {
    this.program?.close();
    this.program = undefined;
    this.hasToLoad = true;
    this.worked = 0;
  }
}

/** The position that the line begins with, and all moves up to the point on the board. */
function written(line: Line): string {
  const moves = Array.from({ length: line.ply }, (_, ply) =>
    writeMove(line.at(ply).position, line.at(ply + 1).lastMove!),
  );
  const start = makeFen(line.first().position.toSetup());
  return moves.length ? `${start} moves ${moves.join(' ')}` : start;
}

/** What the program says about one move, in a line of its own. */
interface Judgement extends Finding {
  /** How many half-moves it has looked ahead. */
  depth: number;
  /** 1 is the best move. */
  place: number;
  /** How many positions it has seen by then. */
  nodes: number;
  /** The score is only halfway there: it may be better or worse than that. */
  isBound: boolean;
}

function read(line: string): Judgement | undefined {
  const [, depth, place, unit, value, bound, nodes, moves] =
    line.match(
      /^info depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+) (\w+bound )?nodes (\d+) .*pv (.+)$/,
    ) ?? [];
  if (!moves) return undefined;
  return {
    depth: Number(depth),
    place: Number(place),
    nodes: Number(nodes),
    isBound: !!bound,
    score: unit === 'mate' ? { mate: Number(value) } : { cp: Number(value) },
    moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove),
  };
}

/** All moves have been looked at equally far, and to the end. */
const isSettled = (round: Judgement[]) =>
  round.every(({ depth, isBound }) => !isBound && depth === round[0]!.depth);

/** A pawn that reaches the last rank has four of them. */
function numberOfMoves(position: Chess): number {
  return [...position.allDests()].reduce((sum, [from, dests]) => {
    const promotions = position.board.pawn.has(from) ? dests.intersect(SquareSet.backranks()) : [];
    return sum + dests.size() + 3 * [...promotions].length;
  }, 0);
}
