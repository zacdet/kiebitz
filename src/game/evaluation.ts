import { makeFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import { examine, GLANCE, type Examined, type Known, type Question } from '../blunder/examine';
import { once, type Line } from '../board/line';
import { NODES, type Finding } from '../engine/engine';
import { writeMove } from '../engine/uci';
import type { Look } from '../why/game';
import type { Entry, Evaluated, Evaluation } from './entry';
import type { Game } from './game';

/** What the engine has found while a game goes on, and what it still has to look at. */
export class Evaluating {
  /** What is not among the entries of the game, because no move is clear from it so far. */
  private readonly loose = new Map<string, Finding>();

  /**
   * What the engine can look at while nobody waits for it: the position in which the player is to
   * move, and then every move that is still open.
   */
  next(game: Game): Question | undefined {
    const known = this.knownIn(game);
    const { beginning, line, own, turn } = game;
    // If the move is a blunder, the game stops sooner when the long look at this one is there, too.
    const ahead = turn !== 'player' ? [] : beginning.halts ? [GLANCE, NODES] : [GLANCE];
    const nodes = ahead.find((nodes) => !known(line, nodes));
    if (nodes) return { ask: line, nodes };
    for (const move of own) {
      const examined = examine(move.line, beginning.strength, known);
      if ('ask' in examined) return examined;
    }
    return undefined;
  }

  /** How good the last move of the player was, or what the engine has to look at to tell. */
  examine(game: Game): Examined | Question {
    return examine(game.own.at(-1)!.line, game.beginning.strength, this.knownIn(game));
  }

  /** What the engine has found belongs to the game from now on. */
  learn({ ask, nodes }: Question, finding: Finding, game: Game): Game {
    this.loose.set(keyOf(ask, nodes), finding);
    return this.record(game);
  }

  /** The game with an evaluation for every move that is clear by now. */
  record(game: Game): Game {
    const known = this.knownIn(game);
    const { strength } = game.beginning;
    let recorded = knownIn(game.entries);
    return game.own.reduce((game, { line }) => {
      const examined = examine(line, strength, known);
      if ('ask' in examined || !('ask' in examine(line, strength, recorded))) return game;
      const next = game.note(evaluationOf(line, examined.look, examined.nodes));
      // The same move may come once more.
      recorded = knownIn(next.entries);
      return next;
    }, game);
  }

  knownIn({ entries }: Game): Known {
    const recorded = knownIn(entries);
    return (line, nodes) => this.loose.get(keyOf(line, nodes)) ?? recorded(line, nodes);
  }
}

/** What the engine has found before and after a move, looking at so many positions each time. */
export function evaluationOf(move: Line, { before, after }: Look, nodes: number): Evaluation {
  const found = [written(move.back(), before)];
  if (after) found.push(written(move, after));
  return { kind: 'evaluation', nodes, found };
}

/** All of this was found at once, so there is only one entry for each number of positions. */
export function evaluationsOf(found: Iterable<Question & { finding: Finding }>): Evaluation[] {
  return [...Map.groupBy(found, ({ nodes }) => nodes)].map(([nodes, some]) => ({
    kind: 'evaluation',
    nodes,
    found: some.map(({ ask, finding }) => written(ask, finding)),
  }));
}

function written(line: Line, { score, moves }: Finding): Evaluated {
  let at = line.withoutRest().followedBy(moves);
  const words: string[] = [];
  for (let next = at.forward(); next !== at; next = at.forward()) {
    words.push(writeMove(at.position, next.lastMove!));
    at = next;
  }
  return { position: fenOf(line), ...score, moves: words.join(' ') };
}

/** What these entries say about any position that the engine has looked at. */
export const knownIn = (entries: readonly Entry[]): Known => readBy(findingIn, entries);

/**
 * The same the way it is written, even if some of its moves are against the rules. This is for
 * whoever wants to know first what is worth a check. A blunder that is none here is none there.
 */
export const writtenIn = (entries: readonly Entry[]): Known => readBy(asWritten, entries);

function readBy(
  read: (evaluated: Evaluated, line: Line) => Finding | undefined,
  entries: readonly Entry[],
): Known {
  const known = new Map<string, Evaluated>();
  for (const entry of entries) {
    if (entry.kind !== 'evaluation') continue;
    for (const one of entry.found) known.set(`${entry.nodes} ${one.position}`, one);
  }
  return (line, nodes) => {
    const evaluated = known.get(keyOf(line, nodes));
    return evaluated && read(evaluated, line);
  };
}

/** What was read from evaluations so far. A review asks for the same ones over and over again. */
const findings = new WeakMap<Evaluated, { finding: Finding | undefined }>();

function findingIn(evaluated: Evaluated, line: Line): Finding | undefined {
  let read = findings.get(evaluated);
  if (!read) findings.set(evaluated, (read = { finding: readFinding(evaluated, line) }));
  return read.finding;
}

/**
 * What an evaluation says about the position on the board. If one of its moves is against the rules,
 * somebody has changed the file that it comes from. Then it says nothing, and the engine looks again.
 */
function readFinding(evaluated: Evaluated, line: Line): Finding | undefined {
  const finding = asWritten(evaluated);
  const at = line.position.clone();
  for (const move of finding.moves) {
    if (!at.isLegal(move)) return undefined;
    at.play(move);
  }
  return finding;
}

function asWritten({ position, moves, ...score }: Evaluated): Finding {
  return { score, moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove) };
}

/** The same for every search that finds the same. */
export const keyOf = (line: Line, nodes: number): string => `${nodes} ${fenOf(line)}`;

const fenOf = once(({ position }) => makeFen(position.toSetup()));
