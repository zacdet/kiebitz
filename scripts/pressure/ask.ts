import type { Color } from 'chessops/types';
import { GLANCE } from '../../src/blunder/examine';
import { Line } from '../../src/board/line';
import { ENGINE_VERSION, NODES, type ComparingEngine, type Finding } from '../../src/engine/engine';
import { isSuspicious } from '../../src/review/review';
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
  about: (game: Line, engine: Asking) => Promise<Answer>,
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

/** Like the review itself, it takes a longer look wherever a move seems wrong. */
export async function askForCurve(game: Line, engine: Asking): Promise<string> {
  const lines = game.steps();
  const found: (Finding | undefined)[] = [];
  const look = async (ply: number, nodes: number) => {
    [found[ply]] = await engine.bestMoves(lines[ply]!, 1, nodes);
  };
  for (const { ply } of lines) await look(ply, GLANCE);
  const seenLonger = new Set<number>();
  const next = () =>
    lines
      .filter((line) => isSuspicious(line, ({ ply }) => found[ply]))
      .flatMap(({ ply }) => [ply - 1, ply])
      .find((ply) => !seenLonger.has(ply));
  for (let ply = next(); ply !== undefined; ply = next()) {
    seenLonger.add(ply);
    await look(ply, NODES);
  }
  return lines
    .slice(1)
    .map(({ ply, position }) => write(found[ply], position.turn))
    .join(' ');
}

/** What the engine has found for the side to move, but for White, as in `src/review/cases.json`. */
export function write(finding: Finding | undefined, turn: Color = 'white'): string {
  if (!finding) return '?';
  const { score } = finding;
  const [sign, value] = 'mate' in score ? ['#', score.mate] : ['', score.cp];
  return `${sign}${turn === 'white' ? value : -value}`;
}
