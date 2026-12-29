import 'fake-indexeddb/auto';
import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { SharedEngine } from '../engine/engine';
import { BrowserStorage } from '../progress/browser-storage';
import { Progress } from '../progress/progress';
import { begin, engineThat, move, play } from './game.test-support';
import { keptGame } from './kept';
import { opponents } from './opponents';
import { Table, type View } from './table';

// Only these stand still: the database needs the others.
beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The best moves, by the number of moves before. The last one is mate. */
const answers = ['b1c3', 'e7e5', 'b1c3', 'd8h4'];

const findsAnswers: SharedEngine['bestMoves'] = async (line) => {
  const { ply } = line as Line;
  return [{ moves: [move(answers[ply]!)], score: ply === 3 ? { mate: 1 } : { cp: 0 } }];
};

/** Opens the app once more over the same storage, and with it the page to play on. */
async function open(name: string, bestMoves = findsAnswers) {
  const engine = { ...engineThat(bestMoves), search: async () => undefined };
  const storage = new BrowserStorage(name);
  const { games } = new Progress(storage, noDialogs);
  let view: View | undefined;
  const table = new Table(games, engine, (latest) => (view = latest));
  await table.look();
  table.sitDown();
  return {
    storage,
    games,
    table,
    /** What there is to see: the moves, and whether the game waits for the player or is stuck. */
    get sees() {
      if (!view) return undefined;
      const { game, isWaiting, isStuck } = view;
      const moves = game.line.first().rest.map(makeUci).join(' ');
      return { moves, isWaiting, end: game.end?.by, ...(isStuck && { isStuck }) };
    },
    /** What the board shows since the game has stopped. */
    get halt() {
      return view?.halt;
    },
  };
}

const noDialogs = { save: async () => {}, choose: async () => undefined };

test('after a restart, a game waits until the player goes on with it', async () => {
  const before = await open('restart');
  expect(before.sees).toBe(undefined);
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(1000);
  before.table.play(move('g2g4'));
  // Otherwise the opponent would move there as well.
  before.table.leave();
  await before.games.catchUp();

  const after = await open('restart');
  const waits = { moves: 'f2f3 e7e5 g2g4', isWaiting: true, end: undefined };
  expect(after.sees).toEqual(waits);
  await vi.advanceTimersByTimeAsync(5000);
  expect(after.sees, 'the opponent waits as well').toEqual(waits);
  after.table.goOn();
  await vi.advanceTimersByTimeAsync(1000);
  expect(after.sees).toEqual({
    moves: 'f2f3 e7e5 g2g4 d8h4',
    isWaiting: false,
    end: 'checkmate',
  });
  await after.games.catchUp();
  expect((await open('restart')).sees, 'it is over').toBe(undefined);
  expect((await after.games.list()).games).toMatchObject([{ id: 'one', end: { by: 'checkmate' } }]);
  const kinds = (await after.games.entriesOf('one')).map(({ kind }) => kind);
  expect(kinds, 'each of them once').toEqual(['beginning', ...Array(4).fill('move'), 'end']);
});

test('after a restart, a game that has stopped at a blunder is still there', async () => {
  const before = await open('halt');
  before.table.begin('one', begin('white', { halts: true }));
  before.table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(1000);
  before.table.play(move('g2g4'));
  await vi.advanceTimersByTimeAsync(10_000);
  expect(before.halt?.cost).toBe('mate');
  before.table.leave();
  await before.games.catchUp();

  const after = await open('halt');
  expect(after.sees).toEqual({ moves: 'f2f3 e7e5 g2g4', isWaiting: true, end: undefined });
  expect(after.halt, 'nothing happens yet').toBeUndefined();
  after.table.goOn();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(after.halt?.cost).toBe('mate');
  after.table.hint();
  after.table.reveal();
  after.table.playBest();
  expect(after.halt).toBeUndefined();
  expect(after.sees).toMatchObject({ moves: 'f2f3 e7e5 b1c3' });
  after.table.leave();
  await after.games.catchUp();
  const kinds = (await after.games.entriesOf('one')).map(({ kind }) => kind);
  expect(kinds.slice(kinds.indexOf('halt')), 'the halt only once').toEqual([
    'halt',
    'hint',
    'solution',
    'takenBack',
    'move',
  ]);
});

const findsMate = async () => [{ moves: [move('g1g7')], score: { mate: 1 } }];

/** White could give mate at once, but leaves Black without a move. So the game stops at a draw. */
async function stopAtDraw(name: string) {
  const window = await open(name, findsMate);
  const start = '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1';
  window.table.begin('one', begin('white', { start, halts: true }));
  window.table.play(move('g1g6'));
  await vi.advanceTimersByTimeAsync(1000);
  expect(window.halt).toBeDefined();
  window.table.leave();
  await window.games.catchUp();
  expect((await window.games.list()).games).toMatchObject([{ id: 'one', end: undefined }]);
}

test('a draw at which the game has stopped is the end only once the player stays with it', async () => {
  await stopAtDraw('draw');
  const [first, second] = [await open('draw', findsMate), await open('draw', findsMate)];
  for (const { table } of [first, second]) table.goOn();
  await vi.advanceTimersByTimeAsync(1000);
  expect(first.halt).toBeDefined();
  expect(second.halt).toBeDefined();
  first.table.stay();
  await first.games.catchUp();
  await second.table.look();
  await vi.advanceTimersByTimeAsync(1000);
  expect(second.halt, 'the player has decided in the other window').toBeUndefined();
  expect((await second.games.list()).games).toMatchObject([
    { id: 'one', end: { by: 'stalemate' } },
  ]);
  expect((await open('draw', findsMate)).sees).toBe(undefined);
});

test('whoever wants another game instead of such a draw has not abandoned this one', async () => {
  await stopAtDraw('another instead');
  const after = await open('another instead', findsMate);
  expect(after.sees).toMatchObject({ isWaiting: true });
  after.table.abandon();
  await after.games.catchUp();
  // The list does not know the board, and still says the same as the game.
  const end = { by: 'stalemate' };
  expect((await after.games.list()).games).toMatchObject([{ id: 'one', end }]);
  expect(await keptGame(after.games, 'one')).toMatchObject({ isOver: true, end });
  expect((await open('another instead', findsMate)).sees).toBe(undefined);
});

test('at a halt, the player can stay with their move', async () => {
  const { table, ...window } = await open('stay');
  table.begin('one', begin('white', { halts: true }));
  table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(1000);
  table.play(move('g2g4'));
  await vi.advanceTimersByTimeAsync(10_000);
  table.stay();
  await vi.advanceTimersByTimeAsync(1000);
  expect((await window.games.list()).games.map(({ end }) => end?.by)).toEqual(['checkmate']);
});

test('whoever wants another game instead has abandoned the one before', async () => {
  const before = await open('another');
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  await before.games.catchUp();

  const after = await open('another');
  after.table.abandon();
  expect(after.sees, 'there is room for another one').toBe(undefined);
  after.table.begin('two', begin('white'));
  await after.games.catchUp();
  expect((await after.games.list()).games).toMatchObject([
    { id: 'two', end: undefined },
    { id: 'one', end: { kind: 'end', by: 'abandoned' } },
  ]);
  expect((await open('another')).sees).toMatchObject({ moves: '', isWaiting: true });
});

test('of several games that are not over, the latest one waits, and at most one goes on', async () => {
  const { games } = await open('several');
  const strongest = opponents.length;
  const tooStrong = begin('white', { opponent: { number: strongest + 1, version: 7 } });
  // As if another window had ended it right after somebody has asked for the list
  const over = play(begin('white'), 'f2f3 e7e5 g2g4 d8h4').entries.slice(0, -1);
  const latest = play(begin('white', { opponent: { number: strongest, version: 0 } }), 'f2f3');
  const unfinished = [begin('white'), latest, tooStrong];
  for (const [i, entries] of [...unfinished.map(({ entries }) => entries), over].entries()) {
    // As if they came from several devices
    await games.record(`${i}`, entries, 1000 * (i + 1));
  }
  const window = await open('several');
  expect(window.sees, 'nobody here can play like the opponent of the third').toMatchObject({
    moves: 'f2f3',
    isWaiting: true,
  });
  window.table.abandon();
  expect(window.sees, 'nobody has asked about this one').toMatchObject({
    moves: '',
    isWaiting: true,
  });
  await window.games.catchUp();
  expect((await window.games.list()).games).toMatchObject([
    { id: '3', end: undefined },
    { id: '2', end: undefined },
    { id: '1', end: { by: 'abandoned' } },
    { id: '0', end: undefined },
  ]);
  window.table.abandon();
  expect(window.sees).toBe(undefined);
});

test('a game that the player abandons while the app looks does not come back', async () => {
  const before = await open('looking');
  await before.games.record('one', begin('white').entries, 1000);
  await before.games.record('two', begin('white').entries, 2000);
  const window = await open('looking');
  const { entriesOf } = window.games;
  vi.spyOn(window.games, 'entriesOf').mockImplementation((id) => {
    // By now, it has found the other one.
    if (id === 'one' && window.sees) {
      window.table.abandon();
      window.table.abandon();
    }
    return entriesOf.call(window.games, id);
  });
  await window.table.look();
  expect(window.sees).toBe(undefined);
});

test('whoever comes back finds the game as it has gone on in another window', async () => {
  const first = await open('windows');
  first.table.begin('one', begin('white'));
  first.table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(1000);
  await first.games.catchUp();

  const second = await open('windows');
  second.table.goOn();
  second.table.play(move('g2g4'));
  await second.games.catchUp();
  await first.table.look();
  expect(first.sees).toEqual({ moves: 'f2f3 e7e5 g2g4', isWaiting: false, end: undefined });
  // Now the opponent thinks in both of them, and finds the same.
  await vi.advanceTimersByTimeAsync(1000);
  for (const window of [first, second]) {
    await window.games.catchUp();
    await window.table.look();
    expect(window.sees).toMatchObject({ moves: 'f2f3 e7e5 g2g4 d8h4', end: 'checkmate' });
  }
});

test('the opponent stops thinking about a game that has gone on in another window', async () => {
  const before = await open('overtaken');
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  before.table.leave();
  await before.games.catchUp();
  const [first, second] = [await open('overtaken'), await open('overtaken')];
  second.table.goOn();
  await vi.advanceTimersByTimeAsync(500);
  first.table.goOn();
  // It takes 0.6 seconds for a move, so there it has moved by now, and here it has just begun.
  await vi.advanceTimersByTimeAsync(150);
  second.table.play(move('g2g4'));
  await second.games.catchUp();
  await first.table.look();
  await vi.advanceTimersByTimeAsync(500);
  expect(first.sees).toEqual({ moves: 'f2f3 e7e5 g2g4', isWaiting: false, end: undefined });
});

test('whoever goes on before the app has looked still gets what happened in another window', async () => {
  const before = await open('at once');
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(1000);
  await before.games.catchUp();
  const [first, second] = [await open('at once'), await open('at once')];
  second.table.goOn();
  second.table.play(move('g2g4'));
  await second.games.catchUp();
  const looking = first.table.look();
  first.table.goOn();
  await looking;
  expect(first.sees).toEqual({ moves: 'f2f3 e7e5 g2g4', isWaiting: false, end: undefined });
});

test('the opponent goes on thinking when the player comes back and nothing has happened', async () => {
  const here = await open('undisturbed');
  here.table.begin('one', begin('white'));
  here.table.play(move('f2f3'));
  await vi.advanceTimersByTimeAsync(500);
  await here.table.look();
  // It takes 0.6 seconds for a move.
  await vi.advanceTimersByTimeAsync(150);
  expect(here.sees?.moves).toBe('f2f3 e7e5');
});

test('while the player looks at something else, nothing goes on', async () => {
  const first = await open('elsewhere');
  first.table.begin('one', begin('white'));
  first.table.leave();
  await first.games.catchUp();
  const second = await open('elsewhere');
  second.table.goOn();
  second.table.play(move('f2f3'));
  await second.games.catchUp();
  second.table.leave();

  await first.table.look();
  await vi.advanceTimersByTimeAsync(5000);
  expect(await first.games.entriesOf('one'), 'the opponent waits').toHaveLength(2);
  first.table.sitDown();
  expect(first.sees).toMatchObject({ moves: 'f2f3' });
  await vi.advanceTimersByTimeAsync(1000);
  expect(first.sees).toMatchObject({ moves: 'f2f3 e7e5' });
});

test('a game that waits stays when nobody can read which games there are', async () => {
  const before = await open('not read');
  before.table.begin('one', begin('white'));
  await before.games.catchUp();
  const after = await open('not read');
  vi.spyOn(after.storage.games, 'read').mockRejectedValueOnce(new Error('It is broken'));
  await after.table.look();
  expect(after.sees).toEqual({ moves: '', isWaiting: true, end: undefined });
});

test('a game that waits is gone once it is over in another window', async () => {
  const { games, table } = await open('over');
  table.begin('one', begin('white'));
  await games.catchUp();
  const [first, second] = [await open('over'), await open('over')];
  first.table.goOn();
  first.table.resign();
  await first.games.catchUp();
  await second.table.look();
  expect(second.sees).toBe(undefined);

  first.table.clear();
  first.table.begin('two', begin('black'));
  await first.games.catchUp();
  await second.table.look();
  expect(second.sees).toEqual({ moves: '', isWaiting: true, end: undefined });
});

test('what happens to a game no longer matters once the player is done with it', async () => {
  const before = await open('done');
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  await before.games.catchUp();
  const [first, second] = [await open('done'), await open('done')];
  for (const { table } of [first, second]) table.goOn();
  first.table.resign();
  await first.games.catchUp();
  await second.table.look();
  // There, the player takes the move back and gives up once more.
  second.table.takeBack();
  second.table.resign();
  expect(second.sees).toMatchObject({ moves: '', end: 'resignation' });
  await second.games.catchUp();
  const looking = first.table.look();
  first.table.clear();
  await looking;
  expect(first.sees).toBe(undefined);

  // The same goes for what the opponent is thinking about.
  first.table.begin('two', begin('white'));
  first.table.play(move('f2f3'));
  first.table.clear();
  expect(first.sees).toBe(undefined);
  await vi.advanceTimersByTimeAsync(1000);
  expect(first.sees).toBe(undefined);
});

test('whoever is done with a game finds another one that is not over yet', async () => {
  const window = await open('next');
  window.table.begin('one', begin('white'));
  window.table.resign();
  // As if it came from a file, or from another window
  await window.games.record('two', play(begin('white'), 'f2f3').entries);
  await window.table.look();
  expect(window.sees, 'the one that has just ended stays').toMatchObject({ end: 'resignation' });
  window.table.clear();
  await window.table.look();
  expect(window.sees).toEqual({ moves: 'f2f3', isWaiting: true, end: undefined });
});

test('a game that is over stays until the player has practised since', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const window = await open('practised');
  window.table.begin('one', begin('white'));
  window.table.play(move('f2f3'));
  clock.mockReturnValue(2000);
  await window.table.makeRoom([{ time: 1500 }]);
  expect(window.sees, 'it still goes on').toMatchObject({ moves: 'f2f3', isWaiting: false });
  window.table.resign();
  clock.mockReturnValue(3000);
  // What lies in the future was played while the clock was wrong.
  for (const results of [[], [{ time: 2000 }], [{ time: 2000 }, { time: 3001 }]]) {
    await window.table.makeRoom(results);
    expect(window.sees).toMatchObject({ moves: 'f2f3', end: 'resignation' });
  }
  await window.table.makeRoom([{ time: 3000 }, { time: 3001 }]);
  expect(window.sees).toBe(undefined);
});

test('a game that begins while the app makes room for it stays', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const window = await open('room');
  window.table.begin('one', begin('white'));
  window.table.resign();
  clock.mockReturnValue(3000);
  const making = window.table.makeRoom([{ time: 2000 }]);
  window.table.clear();
  window.table.begin('two', begin('black'));
  await making;
  expect(window.sees).toEqual({ moves: '', isWaiting: false, end: undefined });
});

test('a game that the player takes up again while the app makes room for it stays', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const window = await open('taken up again');
  window.table.begin('one', begin('white'));
  window.table.play(move('f2f3'));
  window.table.resign();
  clock.mockReturnValue(3000);
  const making = window.table.makeRoom([{ time: 2000 }]);
  window.table.takeBack();
  await making;
  expect(window.sees).toEqual({ moves: '', isWaiting: false, end: undefined });
});

test('a game that the player has taken up again in another window stays as well', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const [here, there] = [await open('taken up there'), await open('taken up there')];
  here.table.begin('one', begin('white'));
  here.table.play(move('f2f3'));
  here.table.resign();
  await here.games.catchUp();
  await there.games.entriesOf('one');
  await there.games.record('one', [{ kind: 'takenBack', ply: 0 }]);
  clock.mockReturnValue(3000);
  await here.table.makeRoom([{ time: 2000 }]);
  await here.table.look();
  expect(here.sees).toEqual({ moves: '', isWaiting: false, end: undefined });
});

test('nothing takes the place of a game that has begun meanwhile', async () => {
  const before = await open('meanwhile');
  before.table.begin('one', begin('white'));
  before.table.play(move('f2f3'));
  await before.games.catchUp();
  const after = await open('meanwhile');
  after.table.abandon();
  const looking = before.table.look();
  const again = after.table.look();
  after.table.begin('two', begin('white'));
  await Promise.all([looking, again]);
  expect(after.sees).toEqual({ moves: '', isWaiting: false, end: undefined });
});
