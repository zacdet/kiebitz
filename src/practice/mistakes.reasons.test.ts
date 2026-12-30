import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { ComparingEngine } from '../engine/engine';
import { Attempt } from '../exercise/attempt';
import { askInstead } from '../exercise/instead';
import type { Puzzle } from '../exercise/puzzle';
import { Solving } from '../exercise/solving';
import { supplyOf } from '../exercise/supply.test-support';
import { pastBlundersIn } from '../game/blunders';
import { begin, kept, looked, move, play } from '../game/game.test-support';
import de from '../i18n/de/why';
import { following, type Step } from '../session/round';
import { askAbout } from '../why/ask';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play as playLine } from '../why/play.test-support';
import { sentence } from '../why/sentence';
import { dueNow, mistakes } from './mistakes';
import { attempt, DAY, START, tried } from './results.test-support';
import { mistakesRound } from './rounds';

// The same move in the same position, once at a blunder from a game and once at a puzzle. In a game
// the app compares what falls after it with what falls anyway, and at a puzzle it does not.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/**
 * A game at Lichess, fR3OIuQS: Black has just attacked the bishop with a pawn. It has nowhere to go,
 * so White loses it whatever they play.
 */
const fen = '2r2rk1/4bpp1/1q2pn2/pp1p3b/3P3P/1B1NBP2/PPPQ4/2KR2NR b - - 1 25';

/** What the engine finds after these moves, first at a million positions, then at two. */
const found: Record<string, [WrittenFinding, WrittenFinding]> = {
  a5a4: [
    { cp: -93, moves: 'c1b1 a4b3 c2b3 b5b4 d3f4 b6a7 f4h5 f6h5 g1e2 c8c6 e2c1' },
    { cp: -97, moves: 'c1b1 a4b3 c2b3 b5b4 d3f4 b6a7 f4h5 f6h5 g1e2 c8c6 e2c1' },
  ],
  // The bishop takes a pawn before it falls.
  'a5a4 b3d5': [
    { cp: 393, moves: 'f6d5 g1e2 b5b4 d3c5 d5e3 d2e3 e7c5 d4c5 c8c5 e2d4 f8c8 c1b1 c5d5 h1g1' },
    { cp: 349, moves: 'f6d5 g1e2 b5b4 d1g1 b4b3 a2b3 a4b3 c2c3 b6a6 c1d1 a6a1 d3c1' },
  ],
  // The other bishop does not help either.
  'a5a4 e3g5': [
    { cp: 319, moves: 'a4b3 a2b3 c8a8 d2e3 f6e4 c2c3 f7f6 d3f4 e4g3 g5h6 b5b4 g1e2' },
    { cp: 320, moves: 'a4b3 a2b3 c8a8 d2e3 f6e4 c2c3 f7f6 d3f4 b5b4 c3c4 e4c3 d1e1' },
  ],
};

const keyOf = (position: Chess) => makeFen(position.toSetup());
const known = new Map(
  Object.entries(found).map(([moves, looks]) => [keyOf(playLine(fen, moves).position), looks]),
);
const search: ComparingEngine['search'] = async (position, nodes) =>
  readFinding(known.get(keyOf(position))![nodes / 1e6 - 1]!);
const engine: ComparingEngine = {
  search,
  bestMoves: async (line, _, nodes) => [(await search((line as Line).position, nodes))!],
};

const puzzle: Puzzle = {
  id: 'puzzle',
  fen,
  moves: ['a5a4', 'c1b1'],
  rating: 1500,
  deviation: 80,
  area: 'tactics',
  themes: [],
  source: { name: 'made up', url: '', license: 'CC0-1.0' },
};

/** A round with both of them: the blunder that the player has made in a game, and then the puzzle. */
async function bothIn(blunder: string): Promise<[Step, Step]> {
  const game = play(begin('white', { start: fen, strength: 1800 }), `a5a4 ${blunder}`);
  const [before, after] = [found['a5a4']![0], found[`a5a4 ${blunder}`]![0]];
  const { entries } = looked(game, before, after).resign();
  const [past] = pastBlundersIn(kept('a game', entries, START));
  const results = [attempt(puzzle.id, false, 0)];
  const list = mistakes(results, { blunders: [past!], attempts: [] });
  const supply = supplyOf([puzzle]);
  const games = { recall: async () => [past] };
  const round = await mistakesRound(dueNow(list, START + 4 * DAY), 'b', supply, games);
  const first = await following(round!, results, supply);
  const second = await following(round!, results, supply, [tried(past!, false, 4, 'b')]);
  return [first!, second!];
}

/** The board of the app for it, and an engine for that. */
function boardFor(step: Step): Solving {
  const listeners = { onchange: () => {}, onresult: () => {} };
  if ('blunder' in step) {
    const { blunder } = step;
    return new Solving(Attempt.atBlunder(blunder), askInstead(blunder, engine), listeners);
  }
  return new Solving(
    Attempt.at(step.puzzle, undefined, 'search'),
    (question, signal, tell) => askAbout(question, engine, signal, tell),
    listeners,
  );
}

/** What the app says about a wrong move: next to the reply, and then next to the solution. */
async function saidAbout(wrong: string, step: Step) {
  const player = boardFor(step);
  const says = () => player.attempt.why?.reason && sentence(player.attempt.why.reason, de);
  const until = async (phase: Attempt['phase']) => {
    while (player.attempt.phase !== phase) await vi.advanceTimersToNextTimerAsync();
  };
  player.start();
  await until('player');
  player.play(move(wrong));
  await until('reply');
  await vi.advanceTimersByTimeAsync(1200);
  const atReply = says();
  player.reveal();
  player.end();
  return { atReply, atSolution: says() };
}

test.each([
  { they: 'make the same blunder again', blunder: 'b3d5' },
  { they: 'find another wrong move', blunder: 'e3g5' },
])(
  'when players $they, the reasons of games count, and at a puzzle in the same round those of puzzles',
  async ({ blunder }) => {
    const [first, second] = await bothIn(blunder);
    expect(await saidAbout('b3d5', first)).toEqual({ atSolution: 'Grund nicht sicher' });
    expect(await saidAbout('b3d5', second)).toEqual({
      atReply: 'Dein Läufer wird auf dem neuen Feld geschlagen.',
    });
  },
);
