import { makeUci } from 'chessops/util';
import { expect, test } from 'vitest';
import { position } from '../why/play.test-support';
import type { Finding } from './engine';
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

const threatLine =
  'info depth 6 seldepth 9 multipv 1 score cp 46 nodes 745 nps 106428 hashfull 0 time 7 pv d8e7 b1c3';
const matedLine =
  'info depth 4 seldepth 7 multipv 1 score mate -3 nodes 328 nps 46857 hashfull 0 time 7 pv f3e2 f6b2 e2f3';

/** Whatever does not have to wait for the program has happened. */
const settled = () => new Promise((done) => setTimeout(done));

const read = (finding: Finding | undefined) =>
  finding && { ...finding, moves: finding.moves.map(makeUci).join(' ') };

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
