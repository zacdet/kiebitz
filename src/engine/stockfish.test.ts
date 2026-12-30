import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { play, position } from '../why/play.test-support';
import { startAnew } from './anew';
import type { ComparingEngine, Finding } from './engine';
import { Stockfish, type Connection } from './stockfish';

/** Stands in for the program. The tests say its lines, which are copied from the real one. */
class Program implements Connection {
  readonly told: string[] = [];
  closed = false;

  constructor(
    readonly say: (line: string) => void,
    readonly fail: () => void,
  ) {}

  send(command: string): void {
    this.told.push(command);
  }

  close(): void {
    this.closed = true;
  }
}

function start() {
  const programs: Program[] = [];
  const engine = new Stockfish((say, fail) => {
    const program = new Program(say, fail);
    programs.push(program);
    return program;
  });
  return { engine, programs };
}

const threat = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
const mated = '1k5r/p1NR3p/2Q1pq2/b1P5/2r5/4PKP1/P4PP1/7R w - - 3 30';
const mateInOne = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const caroKann = 'rn1qkbnr/pp2ppp1/2p3bp/8/3P3P/6N1/PPP2PP1/R1BQKBNR w KQkq - 0 7';
const rooks = '8/5pk1/6p1/7p/3R3P/6P1/r4P2/6K1 w - - 0 40';

const threatLine =
  'info depth 6 seldepth 9 multipv 1 score cp 46 nodes 745 nps 106428 hashfull 0 time 7 pv d8e7 b1c3';
const matedLine =
  'info depth 4 seldepth 7 multipv 1 score mate -3 nodes 328 nps 46857 hashfull 0 time 7 pv f3e2 f6b2 e2f3';

/** Whatever does not have to wait for the program has happened. */
const settled = () => new Promise((done) => setTimeout(done));

const read = (finding: Finding | undefined) =>
  finding && { ...finding, moves: finding.moves.map(makeUci).join(' ') };

/** What a search for several moves finds if the program says these lines. */
async function bestMoves(fen: string, count: number, lines: string[], nodes = 3000) {
  const { engine, programs } = start();
  const search = engine.bestMoves(position(fen), count, nodes);
  await settled();
  for (const line of lines) programs[0]!.say(line);
  return (await search).map(read);
}

test('a search finds what the last complete line says', async () => {
  const { engine, programs } = start();
  const search = engine.search(position(threat), 20_000);
  await settled();
  for (const line of [
    'info string Network replica 1: Local memory.',
    'info depth 10 seldepth 11 multipv 1 score cp 25 nodes 9209 nps 400391 hashfull 1 time 23 pv d8e7 d2d3 g8f6 h5d1 c6a5 b1c3 c7c6 g1f3 b7b5',
    'info depth 11 seldepth 16 multipv 1 score cp 28 nodes 12518 nps 431655 hashfull 2 time 29 pv d8e7 d2d3 g8f6 h5d1 c6a5 b1c3 c7c6 g1f3 a5c4 d3c4 d7d6 e1g1',
    'info depth 12 seldepth 17 multipv 1 score cp 29 lowerbound nodes 20020 nps 465581 hashfull 6 time 43 pv d8e7 d2d3',
    'bestmove d8e7 ponder d2d3',
  ]) {
    programs[0]!.say(line);
  }
  expect(read(await search)).toEqual({
    score: { cp: 28 },
    moves: 'd8e7 d2d3 g8f6 h5d1 c6a5 b1c3 c7c6 g1f3 a5c4 d3c4 d7d6 e1g1',
  });
});

test('for a single move, it also counts how far the program has got when it stops', async () => {
  const { engine, programs } = start();
  const search = engine.search(position(rooks), 10_000);
  await settled();
  for (const line of [
    'info depth 11 seldepth 12 multipv 1 score cp 2 nodes 5603 nps 329588 hashfull 0 time 17 pv d4d1 g7h8 g1h1 a2a8 d1f1 a8a7',
    'info depth 12 seldepth 12 multipv 1 score cp 1 nodes 10000 nps 204081 hashfull 3 time 49 pv d4d1 g7h8 g1h1 a2a8 d1c1 a8d8',
    'bestmove d4d1 ponder g7h8',
  ]) {
    programs[0]!.say(line);
  }
  expect(read(await search)).toEqual({
    score: { cp: 1 },
    moves: 'd4d1 g7h8 g1h1 a2a8 d1c1 a8d8',
  });
});

test('it is told the position with all it takes, and to forget what it knew', async () => {
  const { engine, programs } = start();
  for (const fen of [threat, mated]) {
    const search = engine.search(position(fen), 1_000_000);
    await settled();
    programs[0]!.say('bestmove (none)');
    await search;
  }
  expect(programs).toHaveLength(1);
  expect(programs[0]!.told).toEqual([
    'uci',
    'setoption name Hash value 16',
    'ucinewgame',
    `position fen ${threat}`,
    'go nodes 1000000',
    'ucinewgame',
    `position fen ${mated}`,
    'go nodes 1000000',
  ]);
});

test('with a line, it is told how the game came to the position, and castling is a move of the king', async () => {
  const { engine, programs } = start();
  const begin = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // Whoever castles can also put the king onto the rook, as White does here.
  const line = play(begin, 'e2e4 b8c6 g1f3 d7d6 f1e2 c8g4 e1h1 d8d7 h2h3 e8c8 h3g4');
  for (const reached of [line, line.at(7), line.first()]) {
    const search = engine.bestMoves(reached, 1, 1000);
    await settled();
    programs[0]!.say('bestmove (none)');
    await search;
  }
  expect(programs[0]!.told.filter((command) => command.startsWith('position'))).toEqual([
    `position fen ${begin} moves e2e4 b8c6 g1f3 d7d6 f1e2 c8g4 e1g1 d8d7 h2h3 e8c8 h3g4`,
    `position fen ${begin} moves e2e4 b8c6 g1f3 d7d6 f1e2 c8g4 e1g1`,
    `position fen ${begin}`,
  ]);
});

test('of two searches the second waits for the end of the first', async () => {
  const { engine, programs } = start();
  const first = engine.search(position(threat), 1000);
  const second = engine.search(position(mated), 1000);
  await settled();
  const [program] = programs;
  expect(program!.told.at(-2)).toBe(`position fen ${threat}`);
  program!.say(threatLine);
  program!.say('bestmove d8e7 ponder d2d3');
  expect(read(await first)).toEqual({ score: { cp: 46 }, moves: 'd8e7 b1c3' });

  await settled();
  expect(program!.told.at(-2)).toBe(`position fen ${mated}`);
  program!.say(matedLine);
  program!.say('bestmove f3e2 ponder f6b2');
  expect(read(await second)).toEqual({ score: { mate: -3 }, moves: 'f3e2 f6b2 e2f3' });
});

test('a search that is called off ends at once, and its end is not taken for that of the next', async () => {
  const { engine, programs } = start();
  const calledOff = new AbortController();
  const first = engine.search(position(threat), 1000, calledOff.signal);
  await settled();
  const [program] = programs;
  program!.say(threatLine);
  expect(program!.told).not.toContain('stop');
  calledOff.abort();
  expect(program!.told.at(-1)).toBe('stop');

  const second = engine.search(position(mated), 1000);
  await settled();
  expect(program!.told.at(-1)).toBe('stop');
  program!.say('bestmove d8e7 ponder d2d3');
  expect(await first).toBeUndefined();
  await settled();
  expect(program!.told.at(-2)).toBe(`position fen ${mated}`);
  program!.say(matedLine);
  program!.say('bestmove f3e2 ponder f6b2');
  expect(read(await second)).toEqual({ score: { mate: -3 }, moves: 'f3e2 f6b2 e2f3' });
});

test('a search that is called off before its turn never begins', async () => {
  const { engine, programs } = start();
  const calledOff = AbortSignal.abort();
  expect(await engine.search(position(threat), 1000, calledOff)).toBeUndefined();
  expect(programs).toEqual([]);
});

test('whoever calls a search off that is over does not stop the next one', async () => {
  const { engine, programs } = start();
  const calledOff = new AbortController();
  const first = engine.search(position(threat), 1000, calledOff.signal);
  await settled();
  programs[0]!.say(threatLine);
  programs[0]!.say('bestmove d8e7 ponder d2d3');
  await first;
  void engine.search(position(mated), 1000);
  await settled();
  calledOff.abort();
  expect(programs[0]!.told.at(-1)).toBe('go nodes 1000');
});

test('nobody is asked when the game is over', async () => {
  const { engine, programs } = start();
  for (const fen of ['7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1']) {
    expect(await engine.search(position(fen), 1000)).toBeUndefined();
  }
  expect(programs).toEqual([]);
});

test('if the program breaks down, the search has no finding, and the next one starts it anew', async () => {
  const { engine, programs } = start();
  const breakDowns = [
    (program: Program) => program.fail(),
    // It says so and then ends, but not every connection notices the end.
    (program: Program) => program.say('info string CRITICAL ERROR: Command `go` failed.'),
  ];
  for (const [i, breakDown] of breakDowns.entries()) {
    const search = engine.search(position(threat), 1000);
    await settled();
    programs[i]!.say(threatLine);
    breakDown(programs[i]!);
    expect(await search).toBeUndefined();
    expect(programs[i]!.closed).toBe(true);
  }
  const search = engine.search(position(threat), 1000);
  await settled();
  expect(programs).toHaveLength(3);
  expect(programs[2]!.told).toContain('setoption name Hash value 16');
  programs[2]!.say(threatLine);
  programs[2]!.say('bestmove d8e7 ponder d2d3');
  expect(read(await search)).toEqual({ score: { cp: 46 }, moves: 'd8e7 b1c3' });
});

test('if the program breaks down between two searches, the next one starts it anew', async () => {
  const { engine, programs } = start();
  const first = engine.search(position(threat), 1000);
  await settled();
  programs[0]!.say('bestmove d8e7');
  await first;
  programs[0]!.fail();
  void engine.search(position(threat), 1000);
  await settled();
  expect(programs).toHaveLength(2);
});

test('if the program cannot even be started, the search has no finding', async () => {
  const engine = new Stockfish(() => {
    throw new DOMException('Not allowed', 'SecurityError');
  });
  expect(await engine.search(position(threat), 1000)).toBeUndefined();
  expect(await engine.search(position(threat), 1000)).toBeUndefined();
});

describe('a search for several moves', () => {
  test('finds the best ones first, from the last round in which every line is complete', async () => {
    const found = await bestMoves(threat, 3, [
      'info depth 3 seldepth 6 multipv 1 score cp 43 nodes 1120 nps 160000 hashfull 0 time 7 pv d8e7 b1c3 g8f6',
      'info depth 3 seldepth 6 multipv 2 score cp 35 nodes 1120 nps 160000 hashfull 0 time 7 pv d8f6 g1f3 g7g6 h5h3 g6g5',
      'info depth 3 seldepth 4 multipv 3 score cp 31 nodes 1120 nps 160000 hashfull 0 time 7 pv g7g6 h5d1 g8f6',
      'info depth 4 seldepth 5 multipv 1 score cp 43 nodes 2480 nps 275555 hashfull 0 time 9 pv d8e7 b1c3 c6d4',
      'info depth 4 seldepth 8 multipv 2 score cp 30 nodes 2480 nps 275555 hashfull 0 time 9 pv g7g6 h5d1',
      'info depth 4 seldepth 8 multipv 3 score cp -14 nodes 2480 nps 275555 hashfull 0 time 9 pv d8f6 b1c3 g7g6 h5f3 f6f3 g1f3',
      'info depth 5 seldepth 8 multipv 1 score cp 46 nodes 3006 nps 273272 hashfull 0 time 11 pv d8e7 h5d1 g8f6 b1c3 c6d4 d2d3 c7c6',
      'info depth 5 seldepth 7 multipv 2 score cp 32 nodes 3006 nps 273272 hashfull 0 time 11 pv g7g6 h5d1 g8f6 b1c3 f8g7',
      'info depth 5 seldepth 8 multipv 3 score cp -13 upperbound nodes 3006 nps 273272 hashfull 0 time 11 pv d8f6 b1c3',
      'bestmove d8e7 ponder h5d1',
    ]);
    expect(found).toEqual([
      { score: { cp: 43 }, moves: 'd8e7 b1c3 c6d4' },
      { score: { cp: 30 }, moves: 'g7g6 h5d1' },
      { score: { cp: -14 }, moves: 'd8f6 b1c3 g7g6 h5f3 f6f3 g1f3' },
    ]);
  });

  test('leaves out the round that it was in the middle of, even if no line shows that', async () => {
    // It has just begun to look for the second move. In this round, g1f3 has not had its turn yet.
    const lines = [
      'info depth 5 seldepth 8 multipv 1 score cp 59 nodes 6656 nps 1331200 hashfull 1 time 5 pv h4h5 g6h7 f1d3 h7d3 d1d3',
      'info depth 5 seldepth 8 multipv 2 score cp 52 nodes 6656 nps 1331200 hashfull 1 time 5 pv g1f3 e7e6 h4h5 g6h7 f1d3 h7d3 d1d3',
      'info depth 5 seldepth 8 multipv 3 score cp 32 nodes 6656 nps 1331200 hashfull 1 time 5 pv g1e2 g8f6 e2f4 g6h7 f1c4',
      'info depth 6 seldepth 8 multipv 1 score cp 37 nodes 10009 nps 1251125 hashfull 1 time 8 pv h4h5 g6h7 f1d3 h7d3 d1d3 e7e6',
      'info depth 6 seldepth 10 multipv 2 score cp 28 nodes 10009 nps 1251125 hashfull 1 time 8 pv g1h3',
      'info depth 6 seldepth 10 multipv 3 score cp 27 nodes 10009 nps 1251125 hashfull 1 time 8 pv g1e2',
      'bestmove h4h5 ponder g6h7',
    ];
    expect(await bestMoves(caroKann, 3, lines, 10_000)).toEqual([
      { score: { cp: 59 }, moves: 'h4h5 g6h7 f1d3 h7d3 d1d3' },
      { score: { cp: 52 }, moves: 'g1f3 e7e6 h4h5 g6h7 f1d3 h7d3 d1d3' },
      { score: { cp: 32 }, moves: 'g1e2 g8f6 e2f4 g6h7 f1c4' },
    ]);
  });

  test('does not mix two rounds, even if it speaks in the middle of one', async () => {
    // It does so once it has seen ten million positions. The last line is from the round before.
    const lines = [
      'info depth 30 seldepth 2 multipv 1 score mate 1 nodes 9398511 nps 540890 hashfull 999 time 17376 pv h5f7',
      'info depth 30 seldepth 39 multipv 2 score cp -236 nodes 9398511 nps 540890 hashfull 999 time 17376 pv h5d1 f6e4 d2d3',
      'info depth 30 seldepth 40 multipv 3 score cp -244 nodes 9398511 nps 540890 hashfull 999 time 17376 pv h5g5 h7h6 g5e3',
      'info depth 31 seldepth 2 multipv 1 score mate 1 nodes 10503810 nps 537967 hashfull 1000 time 19525 pv h5f7',
      'info depth 31 seldepth 36 multipv 2 score cp -241 nodes 10503810 nps 537967 hashfull 1000 time 19525 pv h5d1 f6e4 d2d3',
      'info depth 30 seldepth 40 multipv 3 score cp -244 nodes 10503810 nps 537967 hashfull 1000 time 19525 pv h5g5 h7h6 g5e3',
      'bestmove h5f7',
    ];
    const found = await bestMoves(mateInOne, 3, lines, 11_000_000);
    expect(found.map((finding) => finding?.score)).toEqual([
      { mate: 1 },
      { cp: -236 },
      { cp: -244 },
    ]);
  });

  test('names mate before pawns', async () => {
    // The last line repeats the round before: the program did not get that far.
    const found = await bestMoves(mateInOne, 3, [
      'info depth 8 seldepth 2 multipv 1 score mate 1 nodes 2746 nps 249636 hashfull 1 time 11 pv h5f7',
      'info depth 8 seldepth 13 multipv 2 score cp -186 nodes 2746 nps 249636 hashfull 1 time 11 pv h5g5 f6e4 g5d8 c6d8',
      'info depth 8 seldepth 10 multipv 3 score cp -225 nodes 2746 nps 249636 hashfull 1 time 11 pv h5h4 c6d4 c4b3 d7d5 e4d5',
      'info depth 9 seldepth 2 multipv 1 score mate 1 nodes 3001 nps 250083 hashfull 1 time 12 pv h5f7',
      'info depth 9 seldepth 14 multipv 2 score cp -215 nodes 3001 nps 250083 hashfull 1 time 12 pv h5g5 f6e4 g5d8 c6d8 g1e2 e4f6',
      'info depth 8 seldepth 10 multipv 3 score cp -225 nodes 3001 nps 250083 hashfull 1 time 12 pv h5h4 c6d4 c4b3 d7d5 e4d5',
      'bestmove h5f7',
    ]);
    expect(found).toEqual([
      { score: { mate: 1 }, moves: 'h5f7' },
      { score: { cp: -186 }, moves: 'h5g5 f6e4 g5d8 c6d8' },
      { score: { cp: -225 }, moves: 'h5h4 c6d4 c4b3 d7d5 e4d5' },
    ]);
  });

  test('finds fewer if the position does not have that many, and each promotion counts', async () => {
    const found = await bestMoves('8/P7/8/8/8/k7/8/K7 w - - 0 1', 8, [
      'info depth 6 seldepth 10 multipv 1 score cp 579 nodes 2537 nps 195153 hashfull 1 time 13 pv a1b1 a3a4 a7a8q a4b3',
      'info depth 6 seldepth 9 multipv 2 score cp 573 nodes 2537 nps 195153 hashfull 1 time 13 pv a7a8q a3b3 a8b7 b3c2',
      'info depth 6 seldepth 7 multipv 3 score cp 464 nodes 2537 nps 195153 hashfull 1 time 13 pv a7a8r a3b3 a8e8',
      'info depth 6 seldepth 7 multipv 4 score cp 19 nodes 2537 nps 195153 hashfull 1 time 13 pv a7a8n a3b4 a1a2 b4a4 a8b6 a4a5',
      'info depth 6 seldepth 9 multipv 5 score cp 12 nodes 2537 nps 195153 hashfull 1 time 13 pv a7a8b a3b4 a1a2 b4a4 a8c6 a4a5',
      'bestmove a1b1 ponder a3a4',
    ]);
    expect(found.map((finding) => finding?.moves.split(' ')[0])).toEqual([
      'a1b1',
      'a7a8q',
      'a7a8r',
      'a7a8n',
      'a7a8b',
    ]);
  });

  test('looks no further ahead than it is allowed to, and stops at the number of positions', async () => {
    const { engine, programs } = start();
    const lines = [
      'info depth 3 seldepth 6 multipv 1 score cp 43 nodes 1120 nps 80000 hashfull 0 time 14 pv d8e7 b1c3 g8f6',
      'info depth 3 seldepth 6 multipv 2 score cp 35 nodes 1120 nps 80000 hashfull 0 time 14 pv d8f6 g1f3 g7g6 h5h3 g6g5',
      'info depth 4 seldepth 5 multipv 1 score cp 43 nodes 2480 nps 137777 hashfull 0 time 18 pv d8e7 b1c3 c6d4',
      'info depth 4 seldepth 8 multipv 2 score cp 30 nodes 2480 nps 137777 hashfull 0 time 18 pv g7g6 h5d1',
    ];
    const outOfNodes = [
      'info depth 5 seldepth 8 multipv 1 score cp 46 nodes 3006 nps 158210 hashfull 0 time 19 pv d8e7 h5d1 g8f6 b1c3 c6d4 d2d3 c7c6',
      'info depth 5 seldepth 7 multipv 2 score cp 32 nodes 3006 nps 158210 hashfull 0 time 19 pv g7g6 h5d1 g8f6 b1c3 f8g7',
    ];
    for (const { depth, nodes, said } of [
      { depth: 4, nodes: 1_000_000, said: lines },
      { depth: 9, nodes: 3000, said: [...lines, ...outOfNodes] },
    ]) {
      const search = engine.bestMoves(position(threat), 2, nodes, undefined, depth);
      await settled();
      expect(programs[0]!.told.at(-1)).toBe(`go depth ${depth} nodes ${nodes}`);
      for (const line of [...said, 'bestmove d8e7']) programs[0]!.say(line);
      expect((await search).map(read)).toEqual([
        { score: { cp: 43 }, moves: 'd8e7 b1c3 c6d4' },
        { score: { cp: 30 }, moves: 'g7g6 h5d1' },
      ]);
    }
  });

  test('finds nothing if it was over before every move had its turn', async () => {
    // It has looked at three of 28 moves by then.
    const found = await bestMoves(threat, 8, [
      'info depth 1 seldepth 7 multipv 1 score cp 61 nodes 232 nps 232000 hashfull 0 time 1 pv g7g6',
      'info depth 1 seldepth 4 multipv 2 score cp 19 nodes 232 nps 232000 hashfull 0 time 1 pv d8e7',
      'info depth 1 seldepth 2 multipv 3 score cp 16 nodes 232 nps 232000 hashfull 0 time 1 pv d8f6',
      'bestmove g7g6',
    ]);
    expect(found).toEqual([]);
  });

  test('is announced to the program, and so is the next one for a single move', async () => {
    const { engine, programs } = start();
    const ask = async (search: Promise<unknown>) => {
      await settled();
      programs.at(-1)!.say('bestmove (none)');
      await search;
    };
    await ask(engine.bestMoves(position(threat), 3, 3000));
    await ask(engine.bestMoves(position(mateInOne), 3, 3000));
    await ask(engine.search(position(threat), 3000));
    // That is every move there is.
    await ask(engine.bestMoves(position(threat), Infinity, 3000));
    const announced = (program: Program) =>
      program.told.filter((command) => /^(setoption name MultiPV|go)/.test(command));
    expect(announced(programs[0]!)).toEqual([
      'setoption name MultiPV value 3',
      'go nodes 3000',
      'go nodes 3000',
      'setoption name MultiPV value 1',
      'go nodes 3000',
      'setoption name MultiPV value 28',
      'go nodes 3000',
    ]);

    // One that is started anew knows nothing of that.
    await ask(engine.bestMoves(position(threat), 3, 3000));
    programs[0]!.fail();
    await ask(engine.bestMoves(position(threat), 3, 3000));
    expect(announced(programs[1]!)).toEqual(['setoption name MultiPV value 3', 'go nodes 3000']);
  });
});

describe('an engine that is unloaded', () => {
  const answer = (program: Program) => {
    program.say(threatLine);
    program.say('bestmove d8e7 ponder b1c3');
  };

  test('ends, and the next search starts it anew', async () => {
    const { engine, programs } = start();
    const first = engine.bestMoves(position(threat), 3, 1000);
    await settled();
    programs[0]!.say('bestmove (none)');
    await first;
    engine.unload();
    expect(programs[0]!.closed).toBe(true);
    expect(programs, 'nobody has asked for anything').toHaveLength(1);

    const second = engine.bestMoves(position(threat), 3, 1000);
    await settled();
    expect(programs[1]!.told).toEqual([
      'uci',
      'setoption name Hash value 16',
      'setoption name MultiPV value 3',
      'ucinewgame',
      `position fen ${threat}`,
      'go nodes 1000',
    ]);
    programs[1]!.say('bestmove (none)');
    await second;
    expect(programs).toHaveLength(2);
  });

  test('need not be there', () => {
    const { engine, programs } = start();
    engine.unload();
    expect(programs).toEqual([]);
  });

  test('begins the search anew that it was in the middle of, and the others wait on', async () => {
    const { engine, programs } = start();
    const first = engine.inBackground.search(position(threat), 1000);
    const second = engine.inBackground.search(position(mated), 1000);
    await settled();
    programs[0]!.say(threatLine);
    engine.unload();
    await settled();
    expect(programs[1]!.told.at(-2)).toBe(`position fen ${threat}`);
    programs[0]!.say('bestmove e8e7');
    await settled();
    expect(programs[1]!.told.at(-2), 'the old one has no say any more').toBe(
      `position fen ${threat}`,
    );
    answer(programs[1]!);
    expect(read(await first)).toEqual({ score: { cp: 46 }, moves: 'd8e7 b1c3' });
    await settled();
    programs[1]!.say(matedLine);
    programs[1]!.say('bestmove f3e2 ponder f6b2');
    expect(read(await second)).toEqual({ score: { mate: -3 }, moves: 'f3e2 f6b2 e2f3' });
    expect(programs).toHaveLength(2);
  });

  test('does not begin a search anew that is called off', async () => {
    const { engine, programs } = start();
    const calledOff = new AbortController();
    const search = engine.search(position(threat), 1000, calledOff.signal);
    await settled();
    calledOff.abort();
    engine.unload();
    expect(await search).toBeUndefined();
    await settled();
    expect(programs).toHaveLength(1);
  });

  test('stays that way if it was only just starting anew', async () => {
    const { engine, programs } = start();
    const rests: number[] = [];
    const starting = startAnew(
      engine,
      () => true,
      async (milliseconds) => void rests.push(milliseconds),
    );
    await settled();
    expect(programs[0]!.told.at(-1)).toBe('go nodes 1');
    // The player has left, and the next page needs the memory.
    engine.unload();
    await settled();
    expect(programs, 'nobody needs it any more').toHaveLength(1);
    await starting;
    expect(rests, 'nothing was loaded that one has to rest from').toHaveLength(1);
  });

  test('says that the next search has to wait for it, and so do the first one and every new start', async () => {
    const { engine, programs } = start();
    const isWaiting: boolean[] = [];
    const ask = async (end: (program: Program) => void) => {
      const search = engine.search(position(threat), 1000);
      await settled();
      isWaiting.push(engine.hasToLoad);
      end(programs.at(-1)!);
      await search;
      isWaiting.push(engine.hasToLoad);
    };
    expect(engine.hasToLoad).toBe(true);
    await ask(answer);
    expect(isWaiting).toEqual([true, false]);
    engine.unload();
    expect(engine.hasToLoad).toBe(true);
    await ask(answer);
    await ask((program) => program.fail());
    expect(isWaiting.slice(2)).toEqual([true, false, false, true]);
  });

  test('tells how much it has worked since then, also in a search that was called off', async () => {
    const { engine, programs } = start();
    expect(engine.worked).toBe(0);
    const first = engine.search(position(threat), 1000);
    await settled();
    answer(programs[0]!);
    await first;
    // Every search counts as a quarter of a million positions more than it has looked at.
    expect(engine.worked).toBe(250_745);
    const goesOn = new AbortController();
    const second = engine.search(position(mated), 1_000_000, goesOn.signal);
    await settled();
    goesOn.abort();
    programs[0]!.say(matedLine);
    programs[0]!.say('bestmove f3e2 ponder f6b2');
    await second;
    expect(engine.worked).toBe(250_745 + 250_328);
    engine.unload();
    expect(engine.worked).toBe(0);
  });
});

describe('a search in the background', () => {
  test('lets one that somebody waits for go first, and then begins anew', async () => {
    const { engine, programs } = start();
    const patient = engine.inBackground.search(position(threat), 1000);
    await settled();
    const [program] = programs;
    const asked = program!.told.slice(-3);
    program!.say(threatLine);

    const urgent = engine.search(position(mated), 1000);
    await settled();
    expect(program!.told.at(-1), 'nothing more until it has stopped').toBe('stop');
    program!.say('bestmove d8e7 ponder b1c3');
    await settled();
    expect(program!.told.at(-2)).toBe(`position fen ${mated}`);
    program!.say(matedLine);
    program!.say('bestmove f3e2 ponder f6b2');
    expect(read(await urgent)).toEqual({ score: { mate: -3 }, moves: 'f3e2 f6b2 e2f3' });

    await settled();
    expect(program!.told.slice(-3)).toEqual(asked);
    program!.say(
      'info depth 7 seldepth 9 multipv 1 score cp 51 nodes 998 nps 199600 hashfull 0 time 5 pv g7g6',
    );
    program!.say('bestmove g7g6');
    expect(read(await patient)).toEqual({ score: { cp: 51 }, moves: 'g7g6' });
  });

  test('begins anew as often as it has to', async () => {
    const { engine, programs } = start();
    const patient = engine.inBackground.search(position(threat), 1000);
    for (const fen of [mated, mateInOne]) {
      await settled();
      programs[0]!.say(threatLine);
      const urgent = engine.search(position(fen), 1000);
      programs[0]!.say('bestmove d8e7 ponder b1c3');
      await settled();
      programs[0]!.say('bestmove (none)');
      await urgent;
    }
    await settled();
    programs[0]!.say(
      'info depth 7 seldepth 9 multipv 1 score cp 51 nodes 998 nps 199600 hashfull 0 time 5 pv g7g6',
    );
    programs[0]!.say('bestmove g7g6');
    expect(read(await patient)).toEqual({ score: { cp: 51 }, moves: 'g7g6' });
    expect(programs[0]!.told.filter((command) => command.startsWith('position'))).toEqual(
      [threat, mated, threat, mateInOne, threat].map((fen) => `position fen ${fen}`),
    );
  });

  test('waits until nobody waits any more, and then goes on in the order in which it was asked', async () => {
    const { engine, programs } = start();
    const over: string[] = [];
    const ask = (name: string, by: ComparingEngine, fen: string) =>
      void by.search(position(fen), 1000).then(() => over.push(name));
    ask('background 1', engine.inBackground, threat);
    ask('background 2', engine.inBackground, mateInOne);
    await settled();
    ask('waited for 1', engine, mated);
    ask('waited for 2', engine, threat);
    // The first one ends because it is stopped. After that, every search comes to its end.
    for (let i = 0; i < 5; i++) {
      programs[0]!.say('bestmove (none)');
      await settled();
    }
    expect(over).toEqual(['waited for 1', 'waited for 2', 'background 1', 'background 2']);
    expect(programs[0]!.told.filter((command) => command.startsWith('position'))).toEqual(
      [threat, mated, threat, threat, mateInOne].map((fen) => `position fen ${fen}`),
    );
  });

  test('does not begin anew if it is called off by then', async () => {
    const { engine, programs } = start();
    const calledOff = new AbortController();
    const patient = engine.inBackground.search(position(threat), 1000, calledOff.signal);
    await settled();
    const urgent = engine.search(position(mated), 1000);
    programs[0]!.say('bestmove d8e7');
    await settled();
    calledOff.abort();
    expect(programs[0]!.told.at(-1), 'the other one goes on').toBe('go nodes 1000');
    programs[0]!.say(matedLine);
    programs[0]!.say('bestmove f3e2');
    expect(await urgent).toBeDefined();
    expect(await patient).toBeUndefined();
    expect(programs[0]!.told.filter((command) => command.startsWith('go'))).toHaveLength(2);
  });

  test('begins anew as well if the program breaks down while it lets another one go first', async () => {
    const { engine, programs } = start();
    const patient = engine.inBackground.search(position(threat), 1000);
    await settled();
    const urgent = engine.search(position(mated), 1000);
    programs[0]!.say('bestmove d8e7');
    await settled();
    programs[0]!.fail();
    expect(await urgent).toBeUndefined();
    await settled();
    programs[1]!.say(threatLine);
    programs[1]!.say('bestmove d8e7 ponder b1c3');
    expect(read(await patient)).toEqual({ score: { cp: 46 }, moves: 'd8e7 b1c3' });
  });
});
