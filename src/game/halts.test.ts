import type { Chess } from 'chessops/chess';
import { INITIAL_FEN, makeFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Finding, SharedEngine } from '../engine/engine';
import de from '../i18n/de/why';
import { askAbout, PATIENCE } from '../why/ask';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play as playLine } from '../why/play.test-support';
import { sentence } from '../why/sentence';
import { blundersIn } from './blunders';
import type { Entry } from './entry';
import { Game } from './game';
import { allMoves, begin, engineThat, kept, move } from './game.test-support';
import { Playing, type Scene } from './playing';
import { summarize } from './summary';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

/** A game up to a blunder. */
interface Example {
  start?: string;
  player: Color;
  strength?: number;
  /** Everything up to the blunder, which comes last. */
  moves: string;
  /** What the engine finds after these moves. Everywhere else, both sides stand equally well. */
  finds: Record<string, WrittenFinding>;
}

/** White puts a knight where the queen takes it. */
const knight: Example = {
  player: 'white',
  moves: 'e2e4 e7e5 g1f3 b8c6 f3g5',
  finds: {
    'e2e4 e7e5 g1f3 b8c6': { cp: 30, moves: 'f1b5 a7a6' },
    'e2e4 e7e5 g1f3 b8c6 f3g5': { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
    // This is hardly better.
    'e2e4 e7e5 g1f3 b8c6 f3e5': { cp: 400, moves: 'c6e5 d2d4 e5g6 b1c3 g8f6 f1e2' },
  },
};

/** The queen was under attack, and White moves something else. This one is from a real game. */
const queen: Example = {
  start: 'r2qkbnr/1bpp1ppp/np6/p3p3/Q7/2P3PN/PP1PPP1P/RNB1KBR1 b Qkq - 1 6',
  player: 'white',
  moves: 'b7c6 b1a3',
  finds: {
    b7c6: { cp: -86, moves: 'a4d1 g8f6 d2d4 d8e7 c1g5 g7g6 d4e5 e7e5 d1d4 e5d4 c3d4 f6e4' },
    'b7c6 b1a3': {
      cp: 965,
      moves: 'c6a4 f2f3 d7d5 g1h1 f8a3 b2a3 g8e7 e2e3 e8g8 a1b1 e5e4 f3e4',
    },
  },
};

/** White could give mate at once, and stands well all the same. This one is from a real game, too. */
const mate: Example = {
  start: 'q7/2p1r2p/3k4/P7/2PQ4/8/5PPP/5RK1 b - - 5 39',
  player: 'white',
  strength: 1000,
  moves: 'd6c6 c4c5',
  finds: {
    d6c6: { mate: 1, moves: 'd4d5' },
    'd6c6 c4c5': {
      cp: -667,
      moves: 'a8a5 d4f6 c6d7 f1d1 d7e8 f6h8 e8f7 h8h7 f7f6 h7h4 f6f7 h4c4',
    },
  },
};

/** A knight attacks the queen and the rook. This one is from a real game as well. */
const fork: Example = {
  start: 'rnbqkb1r/pp2pppp/3p1n2/2p5/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 4',
  player: 'black',
  moves: 'f3g5 b8c6',
  finds: {
    f3g5: { cp: 49, moves: 'e7e6 d2d3 d6d5 e4d5 e6d5 c4b5 b8c6 e1g1 f8e7 b5c6 b7c6 f1e1' },
    'f3g5 b8c6': {
      cp: 602,
      moves: 'g5f7 d8c7 f7h8 d6d5 e4d5 c7e5 e1f1 f6d5 b1c3 c8e6 d1e1 d5e3',
    },
  },
};

/** What the opponent wins there, in words and on the board. */
const forked = 'Gabel: Der gegnerische Springer greift Dame und Turm an.';
const forkMarks: Mark[] = [
  { kind: 'arrow', from: 53, to: 59, theirs: true },
  { kind: 'arrow', from: 53, to: 63, theirs: true },
  { kind: 'circle', square: 63 },
];

/** The position gets worse, and nobody can say why in a sentence. */
const quiet: Example = {
  player: 'white',
  moves: 'e2e4 e7e5 g2g4',
  finds: {
    'e2e4 e7e5': { cp: 20, moves: 'g1f3 b8c6' },
    'e2e4 e7e5 g2g4': { cp: 230, moves: 'd7d5 e4d5 d8d5 g1f3 b8c6 f1g2' },
  },
};

/** The position before the blunder with the knight. */
const beforeKnight = 'e2e4 e7e5 g1f3 b8c6';

/** Everything that the player can do after a halt. */
const ways: ((playing: Playing) => void)[] = [
  (playing) => playing.play(move('f1b5')),
  (playing) => {
    playing.reveal();
    playing.playBest();
  },
  (playing) => playing.stay(),
];

const movesOf = (line: Line) => line.first().rest.slice(0, line.ply).map(makeUci).join(' ');

/** Somebody at a game against an opponent who knows what comes next in the example. */
function sitDown(
  example: Example,
  {
    halts = true,
    needs = 0,
    entries,
  }: { halts?: boolean; needs?: number; entries?: readonly Entry[] } = {},
) {
  const { player, start = INITIAL_FEN, strength = 1500, finds } = example;
  const state = { needs, works: true };
  const asked: string[] = [];
  /** What the engine is looking for at the moment. */
  const busy = new Set<string>();
  const byPosition = new Map(
    Object.entries(finds).map(([moves, found]) => [
      makeFen(playLine(start, moves).last().position.toSetup()),
      found,
    ]),
  );
  /** What it finds takes a while, unless nobody wants to know any more. */
  const later = async <T>(found: T, nodes: number, signal?: AbortSignal) => {
    const time = (state.needs * nodes) / 1_000_000;
    if (time) {
      await new Promise<void>((done) => {
        const timer = setTimeout(done, time);
        signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          done();
        });
      });
    }
    return state.works && !signal?.aborted ? found : undefined;
  };
  const bestMoves =
    (priority: string): SharedEngine['bestMoves'] =>
    async (position, _count, nodes, signal, depth) => {
      const line = position as Line;
      const moves = movesOf(line);
      const { [moves]: found } = finds;
      if (depth === undefined) {
        const search = `${priority} ${nodes}: ${moves}`;
        asked.push(search);
        busy.add(search);
        const finding = readFinding(found ?? { cp: 0, moves: allMoves(line.position)[0]! });
        const answer = await later(finding, nodes, signal);
        busy.delete(search);
        return answer ? [answer] : [];
      }
      asked.push(`opponent: ${moves}`);
      const upcoming = example.moves.split(' ').slice(0, line.ply + 1);
      const isOnTheWay = upcoming.slice(0, -1).join(' ') === moves && upcoming.length > line.ply;
      const next = isOnTheWay
        ? upcoming.at(-1)!
        : (found?.moves.split(' ')[0] ?? allMoves(line.position)[0]!);
      const answer = await later<Finding>({ moves: [move(next)], score: { cp: 0 } }, 0, signal);
      return answer ? [answer] : [];
    };
  const engine: SharedEngine = {
    ...engineThat(bestMoves('now'), bestMoves('later')),
    search: (position: Chess, nodes, signal) => {
      asked.push(`why ${nodes}`);
      const found = byPosition.get(makeFen(position.toSetup()));
      return later(found && readFinding(found), nodes, signal);
    },
  };
  const scenes: Scene[] = [];
  const game = entries ? Game.of(entries) : begin(player, { start, strength, halts });
  const playing = new Playing(game, engine, (scene) => scenes.push(scene));
  playing.start();
  return {
    asked,
    busy,
    playing,
    scenes,
    state,
    /** What there is to see now. */
    get halt() {
      return scenes.at(-1)!.halt;
    },
    moves: () => movesOf(playing.game.line),
    kinds: () => playing.game.entries.map(({ kind }) => kind),
  };
}

type Player = ReturnType<typeof sitDown>;

/** Both sides play up to the blunder. Every time the player thinks for ten seconds. */
async function playUpTo({ moves }: Example, { playing }: Player) {
  const all = moves.split(' ');
  for (const [ply, uci] of all.entries()) {
    while (playing.game.turn === 'opponent') await after(100);
    if (playing.game.line.ply > ply) continue;
    await after(10_000);
    playing.play(move(uci));
  }
  expect(movesOf(playing.game.line)).toBe(moves);
  // What the engine finds in no time comes at once.
  await after(0);
}

/** What is on the board now, with the arrow for what comes next, and what stands beside it. */
function seen({ halt }: Player) {
  const { canMove, cost, line, marks } = halt!;
  return { moves: movesOf(line), marks, cost, canMove };
}

/** What the app says about the blunder, in its own words. */
function says({ halt }: Player): string | undefined {
  const { says } = halt!;
  return typeof says === 'object' ? sentence(says, de) : says;
}

describe('without halts', () => {
  test('the app silently finds out which moves were blunders', async () => {
    const player = sitDown(knight, { halts: false });
    await playUpTo(knight, player);
    await after(1000);
    expect(player.moves(), 'the opponent plays on as always').toBe(`${knight.moves} d8g5`);
    const blunders = blundersIn(player.playing.game.entries);
    expect(blunders.map(({ line }) => movesOf(line))).toEqual([knight.moves]);
    expect(player.scenes.some(({ halt }) => halt)).toBe(false);
  });

  test('nobody ever waits for that, and only what could be a blunder gets a long look', async () => {
    const player = sitDown(knight, { halts: false });
    await playUpTo(knight, player);
    await after(1000);
    expect(player.asked.filter((search) => search.startsWith('now'))).toEqual([]);
    const searches = player.asked.filter((search) => search.startsWith('later'));
    expect(searches.filter((search) => search.includes('1000000'))).toEqual([
      'later 1000000: e2e4 e7e5 g1f3 b8c6',
      'later 1000000: e2e4 e7e5 g1f3 b8c6 f3g5',
    ]);
    expect(new Set(searches).size, 'it looks at nothing twice').toBe(searches.length);
  });

  test('a move that comes again before that is clear is kept only once', async () => {
    const player = sitDown(knight, { halts: false, needs: 3000 });
    await playUpTo(knight, player);
    player.playing.takeBack();
    player.playing.play(move('f3g5'));
    await after(20_000);
    const { entries } = player.playing.game;
    const evaluations = entries.filter((entry) => entry.kind === 'evaluation');
    const positions = evaluations.map(({ found }) => found.map(({ position }) => position).join());
    expect(positions.at(-1), 'the knight is on g5').toContain('/4p1N1/');
    expect(new Set(positions).size).toBe(positions.length);
  });

  test('it goes on after the end of the game, until there is nothing left to look at', async () => {
    const player = sitDown(knight, { halts: false, needs: 3000 });
    await playUpTo(knight, player);
    player.playing.resign();
    expect(blundersIn(player.playing.game.entries)).toEqual([]);
    await after(20_000);
    expect(blundersIn(player.playing.game.entries)).toHaveLength(1);
    expect(player.playing.game.end?.by).toBe('resignation');
    const { game } = player.scenes.at(-1)!;
    expect(game, 'whoever listens has all of it').toBe(player.playing.game);
    const { length } = player.asked;
    await after(3_600_000);
    expect(player.asked).toHaveLength(length);
  });
});

describe('with halts', () => {
  test('the opponent does not answer a blunder', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    await after(60_000);
    expect(player.moves()).toBe(knight.moves);
  });

  test('the opponent answers any other move as fast as always', async () => {
    const player = sitDown(knight);
    await after(1000);
    player.playing.play(move('e2e4'));
    await after(599);
    expect(player.moves()).toBe('e2e4');
    await after(1);
    expect(player.moves()).toBe('e2e4 e7e5');
    expect(player.scenes.some(({ halt }) => halt)).toBe(false);
  });

  test('the board shows the best reply and what the blunder costs, then it goes back', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    const [g5, d8] = [38, 59];
    expect(seen(player)).toEqual({
      moves: knight.moves,
      marks: [{ kind: 'wrong', square: g5 }],
      cost: undefined,
      canMove: false,
    });
    await after(1000);
    expect(seen(player)).toEqual({
      moves: knight.moves,
      marks: [{ kind: 'arrow', from: d8, to: g5, theirs: true }],
      cost: undefined,
      canMove: false,
    });
    await after(1200);
    expect(seen(player)).toEqual({
      moves: `${knight.moves} d8g5`,
      marks: [],
      cost: 'material',
      canMove: false,
    });
    await after(3000);
    const back = { moves: 'e2e4 e7e5 g1f3 b8c6', marks: [], cost: 'material', canMove: true };
    expect(seen(player)).toEqual(back);
    await after(3_600_000);
    expect(seen(player), 'the game waits for the player').toEqual(back);
  });

  test('what the opponent wins with a motif, arrows show next to the reply', async () => {
    const player = sitDown(fork);
    await playUpTo(fork, player);
    await after(1000);
    expect(seen(player).marks, 'the reply comes first').toEqual([
      { kind: 'arrow', from: 38, to: 53, theirs: true },
    ]);
    await after(1200);
    expect(says(player)).toBe(forked);
    expect(seen(player)).toMatchObject({ moves: `${fork.moves} g5f7`, marks: forkMarks });
    await after(3000);
    expect(seen(player), 'then it goes on').toMatchObject({
      moves: `${fork.moves} g5f7 d8c7`,
      marks: [{ kind: 'arrow', from: 53, to: 63, theirs: true }],
    });
  });

  test('if the reply alone does not show it, the board goes on for a while', async () => {
    const player = sitDown(quiet);
    await playUpTo(quiet, player);
    await after(2200);
    const [e4, d5] = [28, 35];
    expect(seen(player)).toEqual({
      moves: `${quiet.moves} d7d5`,
      marks: [{ kind: 'arrow', from: e4, to: d5 }],
      cost: 'worse',
      canMove: false,
    });
    await after(3000);
    expect(seen(player).moves).toBe(`${quiet.moves} d7d5 e4d5`);
    await after(1200);
    expect(seen(player).moves, 'it stops before the best move').toBe(
      `${quiet.moves} d7d5 e4d5 d8d5`,
    );
    await after(1200);
    expect(seen(player)).toEqual({
      moves: 'e2e4 e7e5',
      marks: [],
      cost: 'worse',
      canMove: true,
    });
  });

  test.each([
    { example: knight, sentence: 'Dein Springer wird auf dem neuen Feld geschlagen.' },
    { example: queen, sentence: 'Das drohte schon vorher: Deine Dame fällt.' },
    { example: mate, sentence: 'missed' },
    { example: quiet, sentence: 'unsure' },
  ])('one sentence stands below that: $sentence', async ({ example, sentence }) => {
    const player = sitDown(example);
    await playUpTo(example, player);
    expect(says(player), 'the board shows the reply first').toBeUndefined();
    await after(2200);
    expect(says(player)).toBe(sentence);
    await after(30_000);
    expect(says(player), 'it stays there').toBe(sentence);
  });
});

describe('after a halt', () => {
  /** The board is back, and the player has read what there is to read. */
  async function haltAt(example: Example, options?: Parameters<typeof sitDown>[1]) {
    const player = sitDown(example, options);
    await playUpTo(example, player);
    await after(30_000);
    expect(player.halt?.canMove).toBe(true);
    return player;
  }

  test('a better move goes on with the game, and the blunder is taken back', async () => {
    const player = await haltAt(knight);
    player.playing.play(move('f1b5'));
    expect(player.halt, 'nothing is left of it').toBeUndefined();
    await after(600);
    expect(player.moves(), 'the opponent goes on').toMatch(/^e2e4 e7e5 g1f3 b8c6 f1b5 \w+$/);
    const { entries } = player.playing.game;
    const last = entries.slice(entries.findIndex(({ kind }) => kind === 'halt'));
    expect(last.map(({ kind }) => kind)).toEqual([
      'halt',
      'takenBack',
      'move',
      'evaluation',
      'move',
    ]);
    expect(last[0]).toEqual({
      kind: 'halt',
      move: 'f3g5',
      cost: 'material',
      lost: { kind: 'newSquare', says: 'newSquare', pieces: ['knight'], about: 38 },
    });
    expect(blundersIn(entries), 'it still was a blunder').toHaveLength(1);
  });

  test('whoever opens the game again sees the same, and nobody looks for the reason again', async () => {
    const { entries } = (await haltAt(fork)).playing.game;
    const again = sitDown(fork, { needs: 4000, entries: structuredClone(entries) });
    await after(2200);
    expect(says(again)).toBe(forked);
    expect(seen(again)).toMatchObject({ moves: `${fork.moves} g5f7`, marks: forkMarks });
    await after(3000);
    expect(seen(again).moves).toBe(`${fork.moves} g5f7 d8c7`);
    expect(again.asked).toEqual([]);
  });

  test.each<[string, unknown]>([
    ['there are none', undefined],
    ['they are damaged', null],
    ['only a newer version can draw them', [{ kind: 'glow', square: 53 }]],
  ])('a reason without arrows still has its sentence: %s', async (_, marks) => {
    const { entries } = (await haltAt(fork)).playing.game;
    const kept = entries.map((entry) =>
      entry.kind === 'halt' ? { ...entry, lost: { ...entry.lost, marks } } : entry,
    );
    const again = sitDown(fork, { entries: JSON.parse(JSON.stringify(kept)) as Entry[] });
    await after(2200);
    expect(says(again)).toBe(forked);
    expect(seen(again).marks, 'the arrow is for the next move').toEqual([
      { kind: 'arrow', from: 59, to: 50 },
    ]);
  });

  test('a move that is no better stops the game again, and then all ways are open again', async () => {
    const other = `${beforeKnight} f3e5`;
    for (const goOn of ways) {
      const player = await haltAt(knight);
      player.playing.play(move('f3e5'));
      await after(0);
      expect(movesOf(player.halt!.line), 'the board shows this one').toBe(other);
      expect(says(player)).toBeUndefined();
      await after(30_000);
      expect(says(player)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
      goOn(player.playing);
      await after(600);
      expect(player.halt).toBeUndefined();
      expect(player.moves().split(' ')).toHaveLength(6);
      expect(blundersIn(player.playing.game.entries)).toHaveLength(2);
    }
  });

  test('the same blunder stops the game again as well', async () => {
    const player = await haltAt(knight);
    player.playing.play(move('f3g5'));
    await after(1000);
    expect(seen(player).marks, 'it begins from the start').toEqual([
      { kind: 'arrow', from: 59, to: 38, theirs: true },
    ]);
    await after(60_000);
    expect(player.moves()).toBe(knight.moves);
    expect(player.kinds().filter((kind) => kind === 'halt')).toHaveLength(1);
  });

  test('if it was still open why it is wrong, the game says so the next time', async () => {
    const player = sitDown(knight, { needs: 4000 });
    await playUpTo(knight, player);
    await after(4500 + 10_000);
    expect(says(player)).toBe('open');
    player.playing.play(move('f3g5'));
    await after(30_000);
    expect(says(player)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
    expect(player.playing.game.entries.at(-1)).toMatchObject({ kind: 'halt', lost: {} });
  });

  test.each([0, 1500, 3000, 30_000])(
    'the player can stay with their move at any time, such as after %i ms',
    async (time) => {
      const player = sitDown(knight);
      await playUpTo(knight, player);
      await after(time);
      player.playing.stay();
      expect(player.halt).toBeUndefined();
      expect(player.moves()).toBe(knight.moves);
      await after(599);
      expect(player.moves()).toBe(knight.moves);
      await after(1);
      expect(player.moves()).toBe(`${knight.moves} d8g5`);
      expect(player.kinds()).toContain('halt');
      expect(player.kinds()).not.toContain('takenBack');
      await after(60_000);
      expect(player.halt, 'it does not come up again').toBeUndefined();
    },
  );

  test('a hint shows which piece has to move, also before the board is back', async () => {
    const [f1, b5] = [5, 33];
    for (const time of [0, 30_000]) {
      const player = sitDown(knight);
      await playUpTo(knight, player);
      await after(time);
      expect(player.halt!.choices.hint).toBe(true);
      player.playing.hint();
      expect(seen(player)).toEqual({
        moves: beforeKnight,
        marks: [{ kind: 'circle', square: f1 }],
        cost: 'material',
        canMove: true,
      });
      expect(player.halt!.choices, 'there is no second one').toEqual({
        hint: false,
        solution: true,
      });
      player.playing.hint();
      expect(player.kinds().filter((kind) => kind === 'hint')).toHaveLength(1);
      await after(60_000);
      expect(seen(player).marks).toHaveLength(1);
      player.playing.play({ from: f1, to: b5 });
      await after(600);
      expect(player.moves().split(' ')).toHaveLength(6);
    }
  });

  test('the solution shows the best move, and says what the player has missed', async () => {
    const player = await haltAt(mate);
    const [d4, d5, c6] = [27, 35, 42];
    // The queen gives mate, and the circle stands around the king.
    const best = [
      { kind: 'arrow', from: d4, to: d5 },
      { kind: 'circle', square: c6 },
    ];
    expect(says(player)).toBe('missed');
    player.playing.playBest();
    expect(player.halt, 'nobody has seen that one yet').toBeDefined();

    player.playing.reveal();
    expect(seen(player)).toMatchObject({ moves: 'd6c6', marks: best, canMove: false });
    expect(says(player)).toBe('Du konntest sofort mattsetzen.');
    await after(1200);
    expect(seen(player)).toMatchObject({ moves: 'd6c6 d4d5', marks: [], canMove: false });
    await after(1200);
    expect(seen(player), 'one can still see it').toMatchObject({
      moves: 'd6c6',
      marks: best,
      canMove: true,
    });
    await after(60_000);
    expect(says(player)).toBe('Du konntest sofort mattsetzen.');
    expect(player.halt!.choices).toEqual({ hint: false, solution: false });

    player.playing.playBest();
    expect(player.playing.game.end?.by).toBe('checkmate');
    expect(player.kinds().slice(-5)).toEqual(['halt', 'solution', 'takenBack', 'move', 'end']);
  });

  test('whoever has seen the solution can still play something else', async () => {
    const player = await haltAt(knight);
    player.playing.reveal();
    const [f1, b5] = [5, 33];
    expect(seen(player).marks, 'more than the move is not certain').toEqual([
      { kind: 'arrow', from: f1, to: b5 },
    ]);
    await after(10_000);
    player.playing.play(move('d2d4'));
    await after(600);
    expect(player.moves()).toMatch(/^e2e4 e7e5 g1f3 b8c6 d2d4 \w+$/);
  });

  test('whoever asks for the solution early sees every step of it for just as long', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    // The arrow for the reply would come after a second.
    await after(900);
    player.playing.reveal();
    await after(1199);
    expect(seen(player).moves).toBe(beforeKnight);
    await after(1);
    expect(seen(player).moves).toBe(`${beforeKnight} f1b5`);
  });

  test('taking back first brings the board back, and then takes back the move before', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    player.playing.takeBack();
    expect(seen(player)).toMatchObject({ moves: beforeKnight, canMove: true });
    expect(player.moves(), 'nothing is decided yet').toBe(knight.moves);
    player.playing.takeBack();
    expect(player.halt).toBeUndefined();
    expect(player.moves()).toBe('e2e4 e7e5');
    expect(player.playing.game.turn).toBe('player');
  });

  test('before the first move there is nothing to take back', async () => {
    const player = await haltAt(queen);
    expect(player.scenes.at(-1)!.canTakeBack).toBe(false);
    expect((await haltAt(knight)).scenes.at(-1)!.canTakeBack).toBe(true);
    const early = sitDown(queen);
    await playUpTo(queen, early);
    expect(early.scenes.at(-1)!.canTakeBack, 'the board can go back').toBe(true);
  });

  test('the player can resign', async () => {
    const player = await haltAt(knight);
    player.playing.resign();
    expect(player.halt).toBeUndefined();
    expect(player.playing.game.end).toEqual({
      kind: 'end',
      by: 'resignation',
      winner: 'black',
    });
    expect(player.moves(), 'the blunder was their last move').toBe(knight.moves);
    await after(60_000);
    expect(player.halt).toBeUndefined();
  });

  test('a move takes as long as the player can think about it', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    // 1 second for the blunder, 1.2 for the arrow and 3 for the reply
    await after(5200 + 1000);
    player.playing.hint();
    await after(3000);
    player.playing.play(move('f1b5'));
    const moves = player.playing.game.entries.filter((entry) => entry.kind === 'move');
    expect(moves.map(({ duration }) => duration).slice(-2)).toEqual([10_000, 4000]);
  });
});

describe('while the engine needs time', () => {
  test('the player waits for the check, and the opponent for the player', async () => {
    const player = sitDown(knight, { needs: 1500 });
    await playUpTo(knight, player);
    await after(1000);
    expect(player.halt, 'that takes a while').toBeUndefined();
    expect(player.moves()).toBe(knight.moves);
    expect(player.asked.some((search) => search === `opponent: ${knight.moves}`)).toBe(false);
    await after(1000);
    expect(player.halt).toBeDefined();
  });

  test('whoever takes the move back stops the check, so the engine is free again', async () => {
    const player = sitDown(knight, { needs: 3000 });
    await playUpTo(knight, player);
    await after(1000);
    expect([...player.busy]).toEqual([`now 1000000: ${knight.moves}`]);
    player.playing.takeBack();
    await after(0);
    expect([...player.busy].filter((search) => search.startsWith('now'))).toEqual([]);
  });

  test('the engine looks at the position while the player thinks', async () => {
    const player = sitDown(knight, { needs: 1500 });
    await playUpTo(knight, player);
    await after(10_000);
    const looks = player.asked.filter((search) => search.endsWith(`: ${beforeKnight}`));
    expect(looks).toEqual([`later 100000: ${beforeKnight}`, `later 1000000: ${beforeKnight}`]);
  });

  test('after five seconds the game goes on, and the blunder comes to light later', async () => {
    const player = sitDown(knight, { needs: 6000 });
    await playUpTo(knight, player);
    await after(4999);
    expect(player.moves()).toBe(knight.moves);
    await after(10);
    expect(player.moves()).toBe(`${knight.moves} d8g5`);
    expect(blundersIn(player.playing.game.entries)).toEqual([]);
    await after(60_000);
    expect(blundersIn(player.playing.game.entries)).toHaveLength(1);
    expect(player.scenes.some(({ halt }) => halt)).toBe(false);
    expect(player.kinds()).not.toContain('halt');
  });

  test('the board waits next to the reply until the reason is there, and then one can read it', async () => {
    // The game stops after 1.1 seconds, and the engine finds the reason 4 seconds later.
    const player = sitDown(fork, { needs: 1000 });
    await playUpTo(fork, player);
    await after(1100 + 2200);
    const reply = `${fork.moves} g5f7`;
    expect(seen(player).moves).toBe(reply);
    expect(says(player)).toBe('open');
    await after(1799);
    expect(says(player)).toBe('open');
    await after(1);
    expect(says(player)).toBe(forked);
    expect(seen(player)).toMatchObject({ moves: reply, marks: forkMarks });
    await after(2999);
    expect(seen(player)).toMatchObject({ moves: reply, marks: forkMarks });
    await after(1);
    expect(seen(player).moves).toBe(`${reply} d8c7`);
  });

  test('a reason that comes before the reply does not put it off', async () => {
    // It comes 1.2 seconds after the game has stopped, while an arrow announces the reply.
    const player = sitDown(fork, { needs: 300 });
    await playUpTo(fork, player);
    await after(330 + 2199);
    expect(seen(player).moves).toBe(fork.moves);
    await after(1);
    expect(seen(player)).toMatchObject({ moves: `${fork.moves} g5f7`, marks: forkMarks });
  });

  test('after five seconds it goes on, and later only the sentence comes up', async () => {
    const player = sitDown(fork, { needs: 4000 });
    await playUpTo(fork, player);
    await after(4400 + 2200 + 4999);
    const reply = `${fork.moves} g5f7`;
    expect(seen(player).moves).toBe(reply);
    await after(1);
    expect(seen(player).moves).toBe(`${reply} d8c7`);
    expect(says(player)).toBe('open');
    await after(30_000);
    expect(says(player)).toBe(forked);
    expect(seen(player)).toMatchObject({ moves: 'f3g5', marks: [], canMove: true });
    expect(player.playing.game.entries.at(-1), 'the arrows are kept').toMatchObject({
      kind: 'halt',
      lost: { marks: forkMarks },
    });
  });

  /** Somebody has been at a puzzle before, and the engine took too long to look at a wrong move. */
  const slowDown = async () => {
    const searchFor = async (time: number) => {
      const wrong = playLine(INITIAL_FEN, 'e2e4');
      const takesLong = new Promise<undefined>((done) =>
        time ? setTimeout(done, time) : done(undefined),
      );
      const engine = { search: () => takesLong };
      const { signal } = new AbortController();
      const asking = askAbout({ move: wrong, solution: wrong.back() }, engine, signal, () => {});
      if (time) await after(time);
      await asking;
    };
    onTestFinished(() => searchFor(0));
    await searchFor(PATIENCE + 1);
  };

  test('on a slow device it does not wait, because that would be in vain every time', async () => {
    await slowDown();
    const player = sitDown(fork, { needs: 4000 });
    await playUpTo(fork, player);
    await after(4400 + 2200 + 2999);
    expect(seen(player).moves).toBe(`${fork.moves} g5f7`);
    await after(1);
    expect(seen(player).moves).toBe(`${fork.moves} g5f7 d8c7`);
  });

  test('if the reason makes it in time there after all, one can read it as long as ever', async () => {
    await slowDown();
    const player = sitDown(fork, { needs: 1000 });
    await playUpTo(fork, player);
    await after(1100 + 2200 + 1800);
    expect(says(player)).toBe(forked);
    await after(2999);
    expect(seen(player)).toMatchObject({ moves: `${fork.moves} g5f7`, marks: forkMarks });
    await after(1);
    expect(seen(player).moves).toBe(`${fork.moves} g5f7 d8c7`);
  });

  test.each<[string, (playing: Playing) => void, string]>([
    ['a hint', (playing) => playing.hint(), 'f3g5'],
    ['to play something else', (playing) => playing.takeBack(), 'f3g5'],
    ['the solution', (playing) => playing.reveal(), 'f3g5 e7e6'],
  ])('whoever wants %s does not wait for the reason', async (_, go, moves) => {
    const player = sitDown(fork, { needs: 4000 });
    await playUpTo(fork, player);
    await after(4400 + 2200 + 1000);
    expect(seen(player).moves).toBe(`${fork.moves} g5f7`);
    go(player.playing);
    expect(seen(player).moves).toBe('f3g5');
    await after(1200);
    expect(seen(player).moves).toBe(moves);
    expect(says(player)).toBe('open');
  });

  test('whoever stays with the move does not wait for it either', async () => {
    const player = sitDown(fork, { needs: 4000 });
    await playUpTo(fork, player);
    await after(4400 + 2200 + 1000);
    player.playing.stay();
    expect(player.halt).toBeUndefined();
    await after(600);
    expect(player.moves()).toBe(`${fork.moves} g5f7`);
  });

  test('whoever goes on earlier does without the reason', async () => {
    const player = sitDown(knight, { needs: 4000 });
    await playUpTo(knight, player);
    await after(4500 + 10_000);
    player.playing.play(move('f1b5'));
    expect(player.playing.game.entries.find(({ kind }) => kind === 'halt')).toEqual({
      kind: 'halt',
      move: 'f3g5',
      cost: 'material',
    });
    await after(600);
    expect(player.moves()).toMatch(/^e2e4 e7e5 g1f3 b8c6 f1b5 \w+$/);
  });

  test('whoever asks for the solution still gets to know the reason', async () => {
    const player = sitDown(mate, { needs: 1000 });
    await playUpTo(mate, player);
    await after(1200);
    player.playing.reveal();
    expect(says(player)).toBe('open');
    await after(4000);
    expect(says(player)).toBe('Du konntest sofort mattsetzen.');
  });
});

describe('the summary of the game knows what has helped the player', () => {
  const other = move('f1b5');
  test.each<[string, (playing: Playing) => void | Promise<void>, string | undefined]>([
    ['they play something else', (playing) => playing.play(other), 'replaced'],
    [
      'they do so after a hint',
      (playing) => {
        playing.hint();
        playing.play(other);
      },
      'replaced',
    ],
    ['they take back the move before as well', (playing) => playing.takeBack(), 'replaced'],
    [
      'they play the solution',
      (playing) => {
        playing.reveal();
        playing.playBest();
      },
      'solution',
    ],
    ['they stay with the blunder', (playing) => playing.stay(), undefined],
    [
      'they do so after a hint',
      (playing) => {
        playing.hint();
        playing.stay();
      },
      undefined,
    ],
    [
      'they do so after they have played it once more',
      async (playing) => {
        playing.play(move('f3g5'));
        await after(0);
        playing.stay();
      },
      undefined,
    ],
  ])('%s', async (_, go, help) => {
    // While the reason is still open, the halt only comes after whatever the player asks for.
    for (const [needs, time] of [
      [0, 10_000],
      [4000, 14_500],
    ] as const) {
      const player = sitDown(knight, { needs });
      await playUpTo(knight, player);
      await after(time);
      expect(says(player) === 'open').toBe(needs > 0);
      await go(player.playing);
      await after(20_000);
      const { game } = player.playing;
      expect(player.kinds()).toContain('halt');
      expect(summarize(kept('one', game.entries))[0]!.help).toBe(help);
    }
  });

  test('they stay with the blunder, and take it back once the opponent has answered', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    player.playing.stay();
    await after(1000);
    expect(player.moves()).toBe(`${knight.moves} d8g5`);
    player.playing.takeBack();
    expect(player.moves()).toBe(beforeKnight);
    const [summary] = summarize(kept('one', player.playing.game.entries));
    expect(summary!.help).toBe('takenBack');
  });
});

describe('if the engine does not work', () => {
  test('the game does not stop, and says that the opponent cannot move', async () => {
    const player = sitDown(knight, { needs: 1000 });
    await playUpTo({ ...knight, moves: beforeKnight }, player);
    await after(10_000);
    player.state.works = false;
    player.playing.play(move('f3g5'));
    await after(1000);
    expect(player.scenes.at(-1)).toMatchObject({ isStuck: true });
    const { length } = player.asked;
    await after(60_000);
    expect(player.asked, 'it does not ask for ever').toHaveLength(length);

    player.state.works = true;
    player.playing.retry();
    await after(1200);
    expect(player.halt, 'by now it can tell').toBeDefined();
  });

  test('the reason is not certain', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    const again = sitDown(knight, { entries: player.playing.game.entries.slice(0, -1) });
    again.state.works = false;
    again.playing.leave();
    again.playing.start();
    await after(2200);
    expect(says(again)).toBe('unsure');
  });
});

describe('a draw on the board', () => {
  /** White could give mate at once, but leaves Black without a move. */
  const draw: Example = {
    start: '8/7k/5K2/8/8/8/8/6Q1 b - - 0 1',
    player: 'white',
    moves: 'h7h8 g1g6',
    finds: { h7h8: { mate: 1, moves: 'g1g7' } },
  };

  test('stops the game if it was won, and nothing says that it is over', async () => {
    const player = sitDown(draw, { needs: 1000 });
    await playUpTo(draw, player);
    const { scenes } = player;
    expect(player.playing.game.end?.by).toBe('stalemate');
    await after(1000);
    expect(seen(player)).toEqual({
      moves: draw.moves,
      marks: [{ kind: 'wrong', square: 46 }],
      cost: 'draw',
      canMove: false,
    });
    expect(says(player)).toBe('open');
    await after(3000);
    expect(seen(player)).toMatchObject({ moves: 'h7h8', canMove: true });
    expect(says(player)).toBe('missed');
    expect(scenes.some(({ game }) => game.isOver)).toBe(false);
    expect(player.kinds()).not.toContain('end');
    player.playing.play(move('g1g7'));
    expect(player.playing.game.end).toEqual({ kind: 'end', by: 'checkmate', winner: 'white' });
  });

  test('stays if the player stays with it', async () => {
    const player = sitDown(draw);
    await playUpTo(draw, player);
    player.playing.stay();
    const { game, halt } = player.scenes.at(-1)!;
    expect(game).toMatchObject({ isOver: true, end: { by: 'stalemate' } });
    expect(game.entries.at(-1)).toEqual(game.end);
    expect(halt).toBeUndefined();
  });

  test.each([
    { way: 'stays with it', goOn: ({ playing }: Player) => playing.stay() },
    { way: 'gives mate instead', goOn: ({ playing }: Player) => playing.play(move('g1g7')) },
  ])('is a blunder ever after, also if the player $way', async ({ goOn }) => {
    const player = sitDown(draw);
    await playUpTo(draw, player);
    goOn(player);
    await after(60_000);
    expect(blundersIn(player.playing.game.entries)).toMatchObject([{ cost: 'draw' }]);
  });

  test('is no blunder if nobody could win', async () => {
    const player = sitDown({
      start: '8/8/8/8/8/1k6/2p5/2K5 b - - 1 58',
      player: 'black',
      moves: 'b3c3',
      finds: {},
    });
    player.playing.play(move('b3c3'));
    await after(0);
    const { game } = player.playing;
    expect(game).toMatchObject({ isOver: true, end: { by: 'stalemate' } });
    expect(game.entries.at(-1)).toEqual(game.end);
    expect(player.halt).toBeUndefined();
  });
});

describe('whoever leaves', () => {
  test('finds the halt again, and the board goes on where it was', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    await after(1500);
    player.playing.leave();
    await after(60_000);
    expect(seen(player).moves).toBe(knight.moves);
    player.playing.start();
    await after(1200);
    expect(seen(player).moves).toBe(`${knight.moves} d8g5`);
  });

  test('during the check still gets the halt', async () => {
    const player = sitDown(knight, { needs: 3000 });
    await playUpTo(knight, player);
    await after(1000);
    player.playing.leave();
    await after(60_000);
    expect(player.halt).toBeUndefined();
    player.playing.start();
    await after(4000);
    expect(player.halt).toBeDefined();
  });

  test('and closes the app finds it there, with what it has already said', async () => {
    const player = sitDown(knight);
    await playUpTo(knight, player);
    await after(30_000);
    player.playing.leave();
    const { entries } = player.playing.game;
    const again = sitDown(knight, { entries: JSON.parse(JSON.stringify(entries)) as Entry[] });
    await after(0);
    expect(seen(again)).toMatchObject({ moves: knight.moves, canMove: false });
    await after(2200);
    expect(says(again)).toBe('Dein Springer wird auf dem neuen Feld geschlagen.');
    expect(again.asked, 'nobody has to look again').toEqual([]);
    await after(30_000);
    expect(again.playing.game.entries, 'nothing is new').toEqual(entries);
    again.playing.play(move('f1b5'));
    await after(600);
    expect(again.moves()).toMatch(/^e2e4 e7e5 g1f3 b8c6 f1b5 \w+$/);
  });

  // It may be about the loss, next to the reply, or about the chance, with marks for the solution.
  test.each(['lost', 'missed'])(
    'finds it there as well if only a newer version of the app knows why: %s',
    async (what) => {
      const player = sitDown(knight);
      await playUpTo(knight, player);
      await after(30_000);
      const reason = { kind: 'fork', says: 'forks', pieces: ['queen'], marks: [{ kind: 'line' }] };
      const halt = { kind: 'halt', move: 'f3g5', cost: 'tempo', [what]: reason };
      const entries = player.playing.game.entries.map((entry) =>
        entry.kind === 'halt' ? halt : entry,
      ) as Entry[];
      const again = sitDown(knight, { entries });
      await after(2200);
      expect(says(again)).toBe('unsure');
      expect(seen(again).cost, 'what it costs can still be told').toBe('material');
      again.playing.reveal();
      expect(says(again)).toBe('unsure');
      const [f1, b5] = [5, 33];
      expect(seen(again).marks).toEqual([{ kind: 'arrow', from: f1, to: b5 }]);
      const all = again.playing.game.entries;
      expect(all, 'the reason stays').toEqual([...entries, { kind: 'solution' }]);
    },
  );
});
