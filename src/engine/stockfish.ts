import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import type { Engine, Finding } from './engine';

/** A program that speaks UCI, the language of chess engines, line by line. */
export interface Connection {
  send(command: string): void;
  close(): void;
}

/** Starts the program. It reports every line it says, and if it breaks down. */
export type Connect = (onoutput: (line: string) => void, onfailure: () => void) => Connection;

export class Stockfish implements Engine {
  /** There is none before the first search, and none after it broke down. */
  private program: Connection | undefined;
  /** What the running search does with a line, and if the program breaks down. */
  private hear: (line: string) => void = () => {};
  private giveUp: () => void = () => {};
  /** The latest search. The next one waits for its end. */
  private latest: Promise<unknown> = Promise.resolve();

  constructor(private readonly connect: Connect) {}

  search(position: Chess, nodes: number, signal?: AbortSignal): Promise<Finding | undefined> {
    const search = this.latest.then(() => this.run(position, nodes, signal));
    this.latest = search;
    return search;
  }

  private async run(
    position: Chess,
    nodes: number,
    signal?: AbortSignal,
  ): Promise<Finding | undefined> {
    if (signal?.aborted || position.isEnd()) return undefined;
    const program = (this.program ??= this.start());
    if (!program) return undefined;
    // It still says `bestmove` then. Until it does, it must not get another position.
    const stop = () => program.send('stop');
    signal?.addEventListener('abort', stop);
    const finding = await new Promise<Finding | undefined>((done) => {
      let latest: Finding | undefined;
      this.hear = (line) => {
        latest = read(line) ?? latest;
        if (line.startsWith('bestmove')) done(latest);
      };
      this.giveUp = () => done(undefined);
      // Without this, what it knows from the search before would change what it finds.
      program.send('ucinewgame');
      program.send(`position fen ${makeFen(position.toSetup())}`);
      program.send(`go nodes ${nodes}`);
    });
    signal?.removeEventListener('abort', stop);
    return signal?.aborted ? undefined : finding;
  }

  private start(): Connection | undefined {
    let program: Connection | undefined;
    const breakDown = () => {
      // Whatever comes after its end does not concern the one that follows.
      if (!program || program !== this.program) return;
      program.close();
      this.program = undefined;
      this.giveUp();
    };
    try {
      program = this.connect(
        (line) => (line.includes('CRITICAL ERROR') ? breakDown() : this.hear(line)),
        breakDown,
      );
    } catch {
      return undefined;
    }
    program.send('uci');
    program.send('setoption name Hash value 16');
    return program;
  }
}

/**
 * What a line says about the search. Lines in which `lowerbound` or `upperbound` follows the score
 * are only halfway there and do not count.
 */
function read(line: string): Finding | undefined {
  const [, unit, value, moves] = line.match(/ score (cp|mate) (-?\d+) nodes .* pv (.+)$/) ?? [];
  if (!moves) return undefined;
  const score = unit === 'mate' ? { mate: Number(value) } : { cp: Number(value) };
  return { score, moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove) };
}
