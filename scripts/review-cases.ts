/**
 * Asks Lichess again about the games in src/review/cases.json, and the engine of the app about some
 * of their moves. `pnpm test review` then shows whether the app still counts like Lichess. For another
 * game, write `{ "game": "…" }` with its id into that file first. Somebody has to have asked Lichess
 * to analyse it, or there is nothing to compare.
 */
import { readFileSync } from 'node:fs';
import { INITIAL_FEN } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { makeUci, moveEquals } from 'chessops/util';
import { Line } from '../src/board/line';
import { chance } from '../src/engine/chance';
import { NODES, type ComparingEngine, type Score } from '../src/engine/engine';
import { readScore, type Case } from '../src/review/cases.test-support';
import { renew } from './cases';

const FILE = 'src/review/cases.json';

/** From so many points on, Lichess counts a move. */
const COUNTS = 5;

/** What Lichess sends about a game, as far as it matters here. */
interface Exported {
  id: string;
  moves: string;
  initialFen?: string;
  division: { middle?: number; end?: number };
  analysis: (({ eval: number } | { mate: number }) & {
    /** The first choice of Lichess, but only where it counts the move that was made instead. */
    best?: string;
  })[];
  players: Record<'white' | 'black', { analysis: Analysed }>;
}

interface Analysed {
  inaccuracy: number;
  mistake: number;
  blunder: number;
  accuracy: number;
  phases?: { opening?: number; middlegame?: number; endgame?: number };
}

const ids = (JSON.parse(readFileSync(FILE, 'utf8')) as Case[]).map(({ game }) => game);
const response = await fetch(
  'https://lichess.org/api/games/export/_ids?evals=true&accuracy=true&division=true&clocks=false',
  { method: 'POST', headers: { accept: 'application/x-ndjson' }, body: ids.join() },
);
if (!response.ok) throw new Error(`Lichess answered ${response.status}`);
const games = new Map(
  (await response.text())
    .trim()
    .split('\n')
    .map((line): Exported => JSON.parse(line))
    .map((game) => [game.id, game]),
);

await renew<Case>(FILE, async ({ game }, engine) => {
  const { analysis, division, initialFen, moves, players } = games.get(game)!;
  if (initialFen && initialFen !== INITIAL_FEN) throw new Error(`${game} begins somewhere else`);
  const line = moves
    .split(' ')
    .reduce((line, san) => line.play(parseSan(line.position, san) as NormalMove), Line.fromStart());
  const found = analysis.map((one) => ('mate' in one ? `#${one.mate}` : `${one.eval}`));
  const isOpen = (ply: number) => !analysis[ply]!.best;
  return {
    game,
    moves: line.first().rest.map(makeUci).join(' '),
    found: found.join(' '),
    firstChoices: await firstChoices(line, found.map(readScore), isOpen, engine),
    phases: {
      ...(division.middle && { middlegame: division.middle }),
      ...(division.end && { endgame: division.end }),
    },
    white: judged(players.white.analysis),
    black: judged(players.black.analysis),
  };
});

/** What it says about one side, in the words of the app. */
function judged({ inaccuracy, mistake, blunder, accuracy, phases }: Analysed): Case['white'] {
  return {
    inaccuracies: inaccuracy,
    mistakes: mistake,
    blunders: blunder,
    accuracy: { game: accuracy, ...phases },
  };
}

/**
 * After how many half-moves the engine plays the same as somebody has, wherever that may matter and
 * Lichess leaves it open.
 */
async function firstChoices(
  game: Line,
  scores: Score[],
  isOpen: (ply: number) => boolean,
  engine: ComparingEngine,
): Promise<number[]> {
  const same: number[] = [];
  for (const [i, after] of scores.entries()) {
    const before = scores[i - 1];
    if (!before || !isOpen(i) || !mayCount(before, after, i % 2 === 0)) continue;
    const line = game.at(i);
    const [best] = await engine.bestMoves(line.withoutRest(), 1, NODES);
    if (moveEquals(line.play(best!.moves[0]!).lastMove!, game.at(i + 1).lastMove!)) same.push(i);
  }
  return same;
}

function mayCount(before: Score, after: Score, isWhite: boolean): boolean {
  if ('mate' in before || 'mate' in after) return true;
  const lost = chance(before) - chance(after);
  return (isWhite ? lost : -lost) >= COUNTS;
}
