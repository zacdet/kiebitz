/** Writes down what the app says about a wrong move. */
import { makeFen } from 'chessops/fen';
import { makeSquare, makeUci } from 'chessops/util';
import { check } from '../src/blunder/check';
import type { Line } from '../src/board/line';
import type { Mark } from '../src/board/marks';
import { written } from '../src/board/marks.test-support';
import { NODES, type Engine } from '../src/engine/engine';
import { Attempt } from '../src/exercise/attempt';
import type { Puzzle } from '../src/exercise/puzzle';
import de from '../src/i18n/de/why';
import { askAbout } from '../src/why/ask';
import { askInGame, lookAt } from '../src/why/game';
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
  cost?: Attempt['cost'];
  /** What the wrong move loses, if that is certain, and the sentence next to the reply, in German. */
  lost?: Lost['kind'];
  loses?: string;
  /** What the player has missed, if that is certain. */
  kind?: Missed['kind'];
  says?: Missed['says'];
  /** The sentence about the wrong move that stands where the solution begins, in German. */
  reason?: string;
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
  let cost: Attempt['cost'];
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
  const said = why?.reason;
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
    reason: said && sentence(said, de),
    marks: written(marks),
  };
}

/** What there is to say about a blunder in a game. */
export interface SaidInGame {
  /** The position before it, and the opponent's move that led to it. */
  fen: string;
  last?: string;
  blunder: string;
  /** What the engine would have played. If it has looked twice, that is what it says in the end. */
  best: string;
  /** The better move that the board shows. A longer look may have found another one. */
  shown?: string;
  /** The reply that the board shows, and what the first look expects after it. */
  reply: string;
  /**
   * Whether the app would stop the game there, for a player of this strength. It goes by the long
   * look, which decides about every blunder. Nobody asks for the short one, which can rule a move out
   * before that.
   */
  halts: boolean;
  /** What the blunder loses, if that is certain, and the sentence about it in German. */
  lost?: Lost['kind'];
  loses?: string;
  /** What is drawn on the board next to that sentence, if anything. */
  proof?: string[];
  /** What the player has missed, if that is certain, with the sentence and the marks. */
  missed?: Missed['kind'];
  misses?: string;
  marks?: string[];
  /** Arrows that belong to another move than the board shows, next to the reply and at the solution. */
  strayProof: string[];
  strayMarks: string[];
}

/** Of these marks, the arrows that begin on an empty square in every one of these positions. */
export function astray(marks: Mark[] = [], shown: Line[]): string[] {
  return marks.flatMap((mark) =>
    mark.kind === 'arrow' && !shown.some(({ position }) => position.board.has(mark.from))
      ? [makeSquare(mark.from) + makeSquare(mark.to)]
      : [],
  );
}

/** Asks the engine about a move in a game, and lets it look for as long as it needs. */
export async function whyItWasABlunder(
  move: Line,
  engine: Engine,
  elo: number,
): Promise<SaidInGame> {
  // In a game, this look decides whether it stops. There may be a longer one for the reason.
  const first = await lookAt(move, NODES, engine);
  const why = first && (await askInGame(move, engine, { first }));
  if (!why) throw new Error('The engine does not work');
  const { look, lost, missed } = why;
  const before = move.back();
  const [reply] = first.after?.moves ?? [];
  const [better] = first.before.moves;
  return {
    fen: makeFen(before.position.toSetup()),
    last: before.lastMove && makeUci(before.lastMove),
    blunder: makeUci(move.lastMove!),
    best: look.before.moves.map(makeUci).join(' '),
    shown: better && makeUci(better),
    reply: first.after?.moves.map(makeUci).join(' ') ?? '',
    halts: check(move, first, elo).isBlunder,
    lost: lost?.kind,
    loses: lost && sentence(lost, de),
    proof: lost?.marks && written(lost.marks),
    missed: missed?.kind,
    misses: missed && sentence(missed, de),
    marks: missed && written(missed.marks),
    strayProof: astray(lost?.marks, [reply ? move.play(reply) : move]),
    // Here the board also shows the better move, and an arrow may go on from where that leads.
    strayMarks: astray(missed?.marks, [before, better ? before.play(better) : before]),
  };
}
