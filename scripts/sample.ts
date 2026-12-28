/** Writes down what the app says about a wrong move. */
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import type { Line } from '../src/board/line';
import { written } from '../src/board/marks.test-support';
import { NODES, type Engine } from '../src/engine/engine';
import { Attempt } from '../src/exercise/attempt';
import type { Puzzle } from '../src/exercise/puzzle';
import de from '../src/i18n/de/why';
import type { Cost } from '../src/why/aftermath';
import { askAbout, TWICE } from '../src/why/ask';
import { whyInGame, type Look } from '../src/why/game';
import type { Lost } from '../src/why/lost';
import { isMissed, type Missed, type NoReason, type Reason } from '../src/why/reason';
import { sentence } from '../src/why/sentence';

export interface Said {
  /** The position before the wrong move, and the opponent's move that led to it. */
  fen: string;
  last: string;
  /** What is left of the solution there. */
  solution: string;
  wrong: string;
  /** What follows the wrong move on the board. */
  reply?: string;
  cost?: Cost;
  /** What the wrong move loses, if that is certain, and the sentence next to the reply, in German. */
  lost?: Lost['kind'];
  loses?: string;
  /** What the player has missed, if that is certain. */
  kind?: Missed['kind'];
  says?: Missed['says'];
  /** The sentence that stands where the solution begins, in German. */
  reason: string;
  /** What is drawn on the board there: arrows like "e2g1" and circles like "g3". */
  marks: string[];
}

/** Plays a wrong move the way a player does, and lets the engine look for as long as it needs. */
export async function whatTheAppSays(puzzle: Puzzle, wrong: Line, engine: Engine): Promise<Said> {
  let attempt = Attempt.at(puzzle, undefined, 'search');
  for (let ply = 1; ply <= wrong.ply; ply++) {
    // The opponent's moves come by themselves.
    const isTheirs = attempt.phase === 'opponent';
    attempt = isTheirs ? attempt.proceed() : attempt.play(wrong.at(ply).lastMove!);
  }
  if (attempt.question) {
    await askAbout(attempt.question, engine, new AbortController().signal, (answer) => {
      attempt = attempt.answer(answer);
    });
  }
  let reply: string | undefined;
  let cost: Cost | undefined;
  let next: Reason | NoReason | undefined;
  while (attempt.phase !== 'player') {
    attempt = attempt.proceed();
    cost ??= attempt.cost;
    if (attempt.line.ply !== wrong.ply + 1) continue;
    reply = makeUci(attempt.line.lastMove!);
    next = attempt.why?.reason;
  }
  const lost = typeof next === 'object' && !isMissed(next) ? next : undefined;
  const { line, marks, why } = attempt.reveal();
  const said = why?.reason ?? 'unsure';
  const missed = isMissed(said) ? said : undefined;
  return {
    fen: makeFen(line.position.toSetup()),
    last: makeUci(line.lastMove!),
    solution: line.rest.map(makeUci).join(' '),
    wrong: makeUci(wrong.lastMove!),
    reply,
    cost,
    lost: lost?.kind,
    loses: lost && sentence(lost, de),
    kind: missed?.kind,
    says: missed?.says,
    reason: sentence(said, de),
    marks: written(marks),
  };
}

/** What there is to say about a blunder in a game. */
export interface SaidInGame {
  /** The position before it, and the opponent's move that led to it. */
  fen: string;
  last?: string;
  wrong: string;
  /** What the engine would have played, and what it expects after the blunder. */
  best: string;
  reply: string;
  /** What the blunder loses, if that is certain, and the sentence about it in German. */
  lost?: Lost['kind'];
  loses?: string;
  /** What the player has missed, if that is certain, with the sentence and the marks. */
  missed?: Missed['kind'];
  misses?: string;
  marks?: string[];
}

/** Lets the engine look at a move before and after it, and once more for longer if that pays off. */
export async function whyItWasABlunder(move: Line, engine: Engine): Promise<SaidInGame> {
  const before = move.back();
  const looks: Look[] = [];
  let why = {} as ReturnType<typeof whyInGame>;
  for (const nodes of [NODES, TWICE]) {
    const best = await engine.search(before.position, nodes);
    if (!best) throw new Error('The engine does not work');
    looks.push({ before: best, after: await engine.search(move.position, nodes) });
    why = whyInGame(move, looks);
    if (!why.lost && !why.missed) break;
  }
  const { lost, missed } = why;
  const last = looks.at(-1)!;
  return {
    fen: makeFen(before.position.toSetup()),
    last: before.lastMove && makeUci(before.lastMove),
    wrong: makeUci(move.lastMove!),
    best: last.before.moves.map(makeUci).join(' '),
    reply: last.after?.moves.map(makeUci).join(' ') ?? '',
    lost: lost?.kind,
    loses: lost && sentence(lost, de),
    missed: missed?.kind,
    misses: missed && sentence(missed, de),
    marks: missed && written(missed.marks),
  };
}
