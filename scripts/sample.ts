/** Writes down what the app says about a wrong move. */
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import type { Line } from '../src/board/line';
import { written } from '../src/board/marks.test-support';
import type { Engine } from '../src/engine/engine';
import { Attempt } from '../src/exercise/attempt';
import type { Puzzle } from '../src/exercise/puzzle';
import de from '../src/i18n/de/why';
import type { Cost } from '../src/why/aftermath';
import { askAbout } from '../src/why/ask';
import type { Reason } from '../src/why/reason';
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
  /** Missing if no reason is certain. That the opponent gives mate only stands in the sentence. */
  kind?: Reason['kind'];
  says?: Reason['says'];
  /** The sentence that stands at the better move, in German. */
  reason: string;
  /** What is drawn on the board there: arrows like "e2g1" and circles like "g3". */
  marks: string[];
}

/** Plays a wrong move the way a player does, and lets the engine look for as long as it needs. */
export async function whatTheAppSays(puzzle: Puzzle, wrong: Line, engine: Engine): Promise<Said> {
  let attempt = Attempt.at(puzzle);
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
  while (attempt.phase !== 'solution') {
    attempt = attempt.proceed();
    cost ??= attempt.cost;
    if (attempt.line.ply === wrong.ply + 1) reply = makeUci(attempt.line.lastMove!);
  }
  const { line, marks, why } = attempt;
  const said = why?.reason ?? 'unsure';
  const reason = typeof said === 'string' ? undefined : said;
  return {
    fen: makeFen(line.position.toSetup()),
    last: makeUci(line.lastMove!),
    solution: line.rest.map(makeUci).join(' '),
    wrong: makeUci(wrong.lastMove!),
    reply,
    cost,
    kind: reason?.kind,
    says: reason?.says,
    reason: sentence(said, de),
    marks: written(marks),
  };
}
