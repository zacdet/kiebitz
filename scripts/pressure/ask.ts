import type { Color } from 'chessops/types';
import { GLANCE, longestOf } from '../../src/blunder/examine';
import { Line } from '../../src/board/line';
import {
  ENGINE_VERSION,
  NODES,
  type ComparingEngine,
  type Finding,
  type SharedEngine,
} from '../../src/engine/engine';
import type { Evaluation } from '../../src/game/entry';
import { knownIn } from '../../src/game/evaluation';
import { begin } from '../../src/game/game.test-support';
import { Reviewing } from '../../src/review/reviewing';
import { withStockfish } from '../stockfish';
import { movedAgain } from './again';
import type { Asked } from './threats';

/** What the engine has found out about all of these games, as in `found.json`. */
export interface Found {
  /** Another version of it may find something else. */
  engine: string;
  /** How many positions it has looked at for every number, and for the curve where a move seems wrong. */
  nodes: { every: number; wrong: number };
  /** Ordinary games, by their ids at Lichess. */
  ordinary: Record<string, Asked>;
  /** The games that are drawn, by their names, also with what the curve of the review is made of. */
  examples: Record<string, Asked & { curve: string }>;
}

type Games = Record<string, Line>;
type Asking = Pick<ComparingEngine, 'bestMoves'>;

/** Asks the engine about everything that draft A and the curve have to know. */
export const ask = async (ordinary: Games, examples: Games): Promise<Found> => ({
  engine: ENGINE_VERSION,
  nodes: { every: GLANCE, wrong: NODES },
  ordinary: await askEach(ordinary, askForThreats),
  examples: await askEach(examples, async (game, engine) => ({
    ...(await askForThreats(game, engine)),
    curve: await askForCurve(game, engine),
  })),
});

async function askEach<Answer>(
  games: Games,
  about: (game: Line, engine: SharedEngine) => Promise<Answer>,
): Promise<Record<string, Answer>> {
  const answers = await withStockfish(Object.values(games), about);
  return Object.fromEntries(Object.keys(games).map((name, i) => [name, answers[i]!]));
}

/** Whoever has just given check cannot move again, so nobody asks about that. */
export async function askForThreats(game: Line, engine: Asking): Promise<Asked> {
  const played = game.steps().slice(1);
  const again = played.map(({ position }) =>
    position.isCheck() ? undefined : Line.from(movedAgain(position)),
  );
  return { played: await findIn(played, engine), again: await findIn(again, engine) };
}

/** What it finds in each of these positions, one after the other. */
async function findIn(lines: (Line | undefined)[], engine: Asking): Promise<string> {
  const found: string[] = [];
  for (const line of lines) {
    const [finding] = line ? await engine.bestMoves(line, 1, GLANCE) : [];
    found.push(write(finding, line?.position.turn));
  }
  return found.join(' ');
}

/** What the review in the app finds out about a game, as if somebody new had played it with White. */
export async function askForCurve(game: Line, engine: SharedEngine): Promise<string> {
  // How strong somebody is also decides which of their moves get a longer look.
  const beginning = begin('white', { strength: 1500 });
  const played = game.first().rest.reduce((before, move) => before.play(move, 0), beginning);
  const entries: Evaluation[] = [];
  await new Promise<void>((done, fail) => {
    const reviewing = new Reviewing(
      played,
      engine,
      ({ hasFailed, isComplete }) => {
        if (hasFailed) fail(new Error('The engine does not work'));
        if (!isComplete) return;
        // Otherwise it would go on with the reasons for the blunders.
        reviewing.leave();
        done();
      },
      (found) => entries.push(...found),
      // Here, nobody has to clear up any memory.
      async () => {},
    );
    reviewing.start();
  });
  const found = longestOf(knownIn(entries));
  const lines = game.steps().slice(1);
  return lines.map((line) => write(found(line), line.position.turn)).join(' ');
}

/** What the engine has found for the side to move, but for White, as in `src/review/cases.json`. */
export function write(finding: Finding | undefined, turn: Color = 'white'): string {
  if (!finding) return '?';
  const { score } = finding;
  const [sign, value] = 'mate' in score ? ['#', score.mate] : ['', score.cp];
  return `${sign}${turn === 'white' ? value : -value}`;
}
