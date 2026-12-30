import type { Color } from 'chessops/types';
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { dueNow, mistakes } from '../practice/mistakes';
import { blunder, DAY, gameWithBlunder, START, tried } from '../practice/results.test-support';
import { BrowserStorage } from '../progress/browser-storage';
import { Games } from '../progress/games';
import { KnownBlunders } from '../progress/known-blunders';
import type { Entry, KeptEntry, RecordedEntry } from './entry';
import { Game } from './game';
import { begin, kept, knightHangsTwice, looked, play, readIn } from './game.test-support';
import { PastBlunders } from './past-blunders';
import { inFile } from './pgn.test-support';
import type { Summary } from './summary';

/** A browser with games in it, and what it remembers about them. */
function browser(name: string) {
  const storage = new BrowserStorage(name);
  const remembered = new Map<string, string>();
  const shelf = {
    getItem: (key: string) => remembered.get(key) ?? null,
    setItem: (key: string, text: string) => void remembered.set(key, text),
    removeItem: (key: string) => void remembered.delete(key),
  };
  return {
    storage,
    shelf,
    remembered,
    /** The app starts there. It is this version of it. */
    start({ version = 'one', rest = async () => {} } = {}) {
      const games = new Games(storage, new KnownBlunders(version, () => shelf));
      const reading = vi.spyOn(games, 'entriesOfEach');
      const past = new PastBlunders(games, rest);
      return {
        games,
        past,
        /** The games with blunders, in the order in which these happened. */
        found: async () => (await past.look()).blunders.map(({ game }) => game),
        /** The games that it has read since somebody asked for the last time. */
        read: () => {
          const ids = reading.mock.calls.flatMap(([ids]) => ids);
          reading.mockClear();
          return ids;
        },
      };
    },
    /** Somebody reads in these games from another device. */
    add: (...games: RecordedEntry[][]) =>
      new Games(storage, new KnownBlunders('one', () => shelf)).add([
        games.flat().map((entry): KeptEntry => ({ ...entry, device: 'another' })),
      ]),
  };
}

/** From now on, it still says which games there are, but not what has happened in them. */
function silence({ games }: BrowserStorage) {
  const { read } = games;
  vi.spyOn(games, 'read').mockImplementation((which) =>
    which.field === 'game' ? Promise.reject(new Error('Busy')) : read.call(games, which),
  );
}

/** Before each game but the latest ten, the app rests until somebody says so. */
function resting() {
  const waiting: (() => void)[] = [];
  const rests = () => vi.waitFor(() => expect(waiting).toHaveLength(1));
  return {
    rest: () => new Promise<void>((done) => void waiting.push(done)),
    rests,
    async goOn() {
      await rests();
      waiting.pop()!();
    },
  };
}

/** What a step in a game says, without anything that comes from where it is kept. */
const told = ({ version, id, game, time, ...entry }: RecordedEntry) => {
  delete (entry as { after?: string }).after;
  return entry as Entry;
};

test('the blunders of all games come in the order in which they happened, and with them the attempts', async () => {
  const here = browser('two games');
  await here.add(gameWithBlunder('two', 1, 1), gameWithBlunder('one', 0));
  const { games, past } = here.start();
  await games.entriesOfEach(['one']);
  await games.record('one', [told(tried(blunder('one', 0), false, 3))], START + 3 * DAY);
  const { blunders, attempts } = await past.look();
  expect(blunders).toEqual([
    { game: 'one', time: START, position: blunder('one', 0).position },
    { game: 'two', time: START + DAY, position: blunder('two', 1, 1).position },
  ]);
  expect(attempts).toMatchObject([{ game: 'one', solved: false, time: START + 3 * DAY }]);
});

test('whoever has asked for all games before hands them over, so that nobody asks twice', async () => {
  const here = browser('handed over');
  await here.add(gameWithBlunder('one', 0));
  const { games, past } = here.start();
  const { games: all } = await games.list();
  const played = { games: all, attempts: await games.attempts() };
  const asking = [vi.spyOn(games, 'list'), vi.spyOn(games, 'attempts')];
  expect(await past.look(played)).toMatchObject({ blunders: [{ game: 'one' }], attempts: [] });
  for (const ask of asking) expect(ask).not.toHaveBeenCalled();
});

test('what somebody has solved stays solved, also if they open the game on another device', async () => {
  const { openedAs, evaluations } = knightHangsTwice();
  const [first, other] = [browser('first device'), browser('other device')];
  const [here, there] = [first.start(), other.start()];
  for (const [{ games }, day] of [
    [here, 0],
    [there, 5],
  ] as const) {
    await games.keep('one', openedAs('white'), START + day * DAY);
    await games.record('one', evaluations);
  }
  const { blunders } = await here.past.look();
  // Nobody has made these moves here. They count as if that was right before the game was opened.
  expect(blunders.map(({ time }) => time - START)).toEqual([-3, -1]);
  const [knight, pawn] = blunders;
  await here.games.record('one', [told(tried(knight!, true, 3))], START + 3 * DAY);
  await there.games.record('one', [told(tried(pawn!, true, 8))], START + 8 * DAY);
  const [ours, theirs] = [await here.games.entriesOf('one'), await there.games.entriesOf('one')];
  await other.add(ours);
  const both = await there.past.look();
  expect(both.blunders).toEqual(blunders);
  expect(mistakes([], both)).toEqual([]);
  expect(await there.past.recall(blunders)).toMatchObject(blunders);
  // The other way round, it is the same.
  await first.add(theirs);
  expect(mistakes([], await first.start().past.look())).toEqual([]);
  expect(mistakes([], { blunders, attempts: [] })).toHaveLength(2);
});

test('if a later version has opened the game before, every blunder stays the one that it was', async () => {
  const { openedAs, evaluations } = knightHangsTwice();
  const [first, later] = [browser('this version'), browser('later version')];
  const [here, there] = [first.start(), later.start()];
  /** This version can read all that has happened there, but not how they have opened the game. */
  const comesFromThere = async () => {
    const entries = await there.games.entriesOf('one');
    await first.add(
      entries.map((entry) =>
        entry.kind === 'beginning' ? ({ ...entry, version: 3 } as unknown as RecordedEntry) : entry,
      ),
    );
  };
  await there.games.keep('one', openedAs('white'), START);
  await there.games.record('one', evaluations, START);
  await comesFromThere();
  await here.games.keep('one', openedAs('white'), START + 4 * DAY);
  const { blunders } = await here.past.look();
  expect(blunders).toHaveLength(2);
  for (const one of (await there.past.look()).blunders) {
    await there.games.record('one', [told(tried(one, false, 3))], START + 3 * DAY);
  }
  await comesFromThere();
  expect(await here.past.recall(blunders)).toMatchObject(blunders);
});

test('if two devices disagree about the side, both have the mistakes of the one chosen last', async () => {
  const opened = (player: Color, moves = '1. Nf3 g5 2. Nh4 0-1') =>
    readIn(inFile({}, moves), player);
  // Black lets a pawn be taken, and then White the knight.
  const evaluations = {
    white: looked(Game.of(opened('white')), { cp: 30, moves: 'f3g5' }, { cp: 420, moves: 'g5h4' }),
    black: looked(
      Game.of(opened('black', '1. Nf3 g5 0-1')),
      { cp: 30, moves: 'e7e5' },
      { cp: 420, moves: 'f3g5' },
    ),
  };
  const [first, other] = [browser('for White'), browser('for Black')];
  const [here, there] = [first.start(), other.start()];
  for (const [{ games }, player, day] of [
    [here, 'white', 0],
    [there, 'black', 2],
  ] as const) {
    await games.keep('one', opened(player), START + day * DAY);
    await games.record('one', [evaluations[player].entries.at(-1)!], START + day * DAY);
  }
  const [knight] = (await here.past.look()).blunders;
  const [pawn] = (await there.past.look()).blunders;
  expect([knight!.time, pawn!.time]).toEqual([START - 1, START + 2 * DAY - 2]);
  await here.games.record('one', [told(tried(knight!, true, 3))], START + 3 * DAY);

  const [ours, theirs] = [await here.games.entriesOf('one'), await there.games.entriesOf('one')];
  await first.add(theirs);
  await other.add(ours);
  const [hereNow, thereNow] = [first.start(), other.start()];
  for (const { past } of [hereNow, thereNow]) {
    expect(mistakes([], await past.look())).toEqual([{ blunder: pawn, time: pawn!.time }]);
  }
  // Whoever goes back to the other side finds everything there as they have left it.
  await thereNow.games.keep('one', opened('white'), START + 6 * DAY);
  const { blunders, attempts } = await other.start().past.look();
  expect(blunders).toEqual([knight]);
  expect(mistakes([], { blunders, attempts })).toEqual([]);
});

describe('if the clock was weeks ahead when somebody has opened a game, it is enough to solve a blunder once', () => {
  const AHEAD = START + 30 * DAY;

  /** The clock is right again. The player solves whatever is due, and this is what is left then. */
  async function solveOnce({ games, past }: ReturnType<ReturnType<typeof browser>['start']>) {
    const due = dueNow(mistakes([], await past.look()), START);
    const blunders = await past.recall(
      due.flatMap((mistake) => ('blunder' in mistake ? mistake.blunder : [])),
    );
    for (const blunder of blunders) {
      await games.record('one', [told(tried(blunder!, true, 0))], START);
    }
    return { solved: blunders.length, left: mistakes([], await past.look()) };
  }

  test('and it is right again when the engine looks at the game', async () => {
    const { openedAs, evaluations } = knightHangsTwice();
    const here = browser('ahead').start();
    await here.games.keep('one', openedAs('white'), AHEAD);
    await here.games.record('one', evaluations, START);
    expect(await solveOnce(here)).toEqual({ solved: 2, left: [] });
  });

  test('and they have been wrong about their side by then', async () => {
    const { openedAs, evaluations } = knightHangsTwice();
    const here = browser('wrong side').start();
    await here.games.keep('one', openedAs('black'), AHEAD);
    await here.games.keep('one', openedAs('white'), START);
    await here.games.record('one', evaluations, START);
    expect(await solveOnce(here)).toEqual({ solved: 2, left: [] });
  });

  test('and they only correct their side on another device', async () => {
    const { openedAs, evaluations } = knightHangsTwice();
    const [first, other] = [browser('wrong clock'), browser('right clock')];
    const [here, there] = [first.start(), other.start()];
    await here.games.keep('one', openedAs('black'), AHEAD);
    await other.add(await here.games.entriesOf('one'));
    await there.games.keep('one', openedAs('white'), START);
    await there.games.record('one', evaluations, START);
    expect(await solveOnce(there)).toEqual({ solved: 2, left: [] });
  });
});

test('as long as a game goes on, nobody hears about its blunders', async () => {
  const here = browser('running');
  const over = gameWithBlunder('one', 0);
  await here.add(over.slice(0, -1));
  const { found, games } = here.start();
  expect(await found()).toEqual([]);
  await games.entriesOf('one');
  await games.record('one', [told(over.at(-1)!)]);
  expect(await found()).toEqual(['one']);
  // The player takes their last move back after all.
  await games.record('one', [{ kind: 'takenBack', ply: 2 }]);
  expect(await found()).toEqual([]);
});

test('every game is read only once, even if the app starts again', async () => {
  const here = browser('restarts');
  await here.add(gameWithBlunder('one', 0), gameWithBlunder('two', 1, 1));
  const before = here.start();
  expect(await before.found()).toEqual(['one', 'two']);
  expect(before.read().toSorted()).toEqual(['one', 'two']);
  expect(await before.found()).toEqual(['one', 'two']);
  const after = here.start();
  expect(await after.found()).toEqual(['one', 'two']);
  expect([...before.read(), ...after.read()]).toEqual([]);

  await here.add(gameWithBlunder('three', 2, 2));
  expect(await after.found()).toEqual(['one', 'two', 'three']);
  expect(after.read()).toEqual(['three']);
});

test('what the engine finds only after the end of a game counts as well', async () => {
  const here = browser('late');
  const { found, games, read } = here.start();
  const steps = gameWithBlunder('one', 0, 0, { isFoundLater: true }).map(told);
  await games.record('one', steps.slice(0, -1));
  expect(await found()).toEqual([]);
  read();
  await games.record('one', steps.slice(-1));
  expect(await found()).toEqual(['one']);
  expect(read()).toEqual(['one']);

  // Or it was found on another device, and comes out of a file.
  const entries = gameWithBlunder('two', 1, 1, { isFoundLater: true });
  await here.add(entries.slice(0, -1));
  expect(await found()).toEqual(['one']);
  await here.add(entries);
  expect((await found()).toSorted()).toEqual(['one', 'two']);
});

test('an attempt says nothing new about the game that it belongs to', async () => {
  const here = browser('attempts');
  await here.add(gameWithBlunder('one', 0));
  const { found, games, read } = here.start();
  await found();
  await games.entriesOf('one');
  read();
  await games.record('one', [told(tried(blunder('one', 0), false, 3))]);
  expect(await found()).toEqual(['one']);
  expect(read()).toEqual([]);
});

test('another version looks through all games again, and until then nothing vanishes', async () => {
  const here = browser('versions');
  await here.add(gameWithBlunder('one', 0), gameWithBlunder('two', 1, 1));
  await here.start({ version: 'one' }).found();
  // The old one has seen something else there.
  for (const [key, text] of here.remembered) {
    here.remembered.set(key, text.replace(/"time":\d+/, `"time":${START - DAY}`));
  }
  const { past, read } = here.start({ version: 'two' });
  const times = async () => (await past.look()).blunders.map(({ time }) => time);
  expect(await times()).toEqual([START - DAY, START - DAY]);
  await vi.waitFor(async () => expect(await times()).toEqual([START, START + DAY]));
  expect(read().toSorted()).toEqual(['one', 'two']);
});

describe('what is remembered about a game may be wrong', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The app has found no blunder in a game, but there is one. Since then, the clock goes this way. */
  async function wrong(name: string, begin: string) {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(begin) });
    const here = browser(name);
    const entries = gameWithBlunder('one', 0, 0, { isFoundLater: true });
    await here.add(entries.slice(0, -1));
    expect(await here.start().found()).toEqual([]);
    const before = [...here.remembered];
    await here.add(entries);
    // The browser crashes, and what it has written last is lost. But the games are kept.
    for (const [key, text] of before) here.remembered.set(key, text);
    return here;
  }

  test('after a crash of the browser, but a week later the app looks again', async () => {
    const here = await wrong('crash', '2026-03-01T12:00');
    vi.setSystemTime(new Date('2026-03-08T11:00'));
    const early = here.start();
    expect(await early.found()).toEqual([]);
    expect(early.read(), 'nothing says that it is wrong').toEqual([]);
    vi.setSystemTime(new Date('2026-03-08T13:00'));
    const late = here.start();
    await vi.waitFor(async () => expect(await late.found()).toEqual(['one']));
    late.read();
    expect(await here.start().found()).toEqual(['one']);
    expect(late.read(), 'only once').toEqual([]);
  });

  test('and if the clock was ahead by then, the app does not wait for that day', async () => {
    const here = await wrong('clock ahead', '2027-03-01T12:00');
    vi.setSystemTime(new Date('2026-03-01T12:00'));
    const { found } = here.start();
    await vi.waitFor(async () => expect(await found()).toEqual(['one']));
  });
});

test('a blunder stays there, however many games come after it', async () => {
  const here = browser('sixty games later');
  const without = play(begin('white'), 'e2e4 e7e5').resign();
  const later = Array.from({ length: 60 }, (_, i) =>
    kept(`later ${i}`, without.entries, START + (i + 1) * DAY),
  );
  await here.add(gameWithBlunder('one', 0), ...later);
  const { found } = here.start();
  await vi.waitFor(async () => expect(await found()).toEqual(['one']));
});

describe('if nobody has looked through many games so far', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `${i}`);
  const games = ids.map((id, i) => gameWithBlunder(id, i, i));

  test('somebody waits for the latest ten, and the others follow by themselves', async () => {
    const here = browser('many');
    await here.add(...games);
    const { rest, goOn } = resting();
    const before = here.start({ rest });
    // The page may even ask twice before the first answer is there.
    const both = await Promise.all([before.found(), before.found()]);
    expect(both).toEqual([ids.slice(-10), ids.slice(-10)]);
    expect(await before.found(), 'it takes more than another question').toEqual(ids.slice(-10));
    await goOn();
    await goOn();
    await vi.waitFor(async () => expect(await before.found()).toEqual(ids.slice(-12)));
    expect(before.read().length, 'no game was read twice').toBe(20);

    // If the app starts again, it goes on from there.
    const after = here.start();
    expect(await after.found()).toEqual(ids.slice(-22));
    await vi.waitFor(async () => expect(await after.found()).toEqual(ids));
    expect(after.read().toSorted()).toEqual(ids.slice(0, -12).toSorted());
  });

  test('what comes to one of the others in the meantime is not lost', async () => {
    const here = browser('many, and more');
    const first = gameWithBlunder('0', 0, 0, { isFoundLater: true });
    await here.add(first.slice(0, -1), ...games.slice(1, 11));
    const { rest, rests, goOn } = resting();
    const app = here.start({ rest });
    await app.found();
    await rests();
    expect(app.read(), 'by now it knows how that game went').toContain('0');
    // The engine has found the blunder on another device.
    await here.add(first);
    await goOn();
    await vi.waitFor(async () => expect(await app.found()).toEqual(ids.slice(0, 11)));
  });
});

test('nobody waits when another version has looked through the games before', async () => {
  const here = browser('waiting for nothing');
  const ids = ['one', 'two', 'three'];
  await here.add(...ids.map((id, i) => gameWithBlunder(id, i, i)));
  await here.start({ version: 'one' }).found();
  // From here on, it takes forever.
  const { found } = here.start({ version: 'two', rest: () => new Promise(() => {}) });
  expect(await found()).toEqual(ids);
  expect(await found()).toEqual(ids);
});

test.each(['g2g4', 'a2a3 a7a6 g2g4'])(
  'a game that makes no sense does not stand in the way of the others: %s',
  async (moves) => {
    const here = browser(`no sense, ${moves}`);
    const found = looked(
      play(begin('white'), moves),
      { cp: 30, moves: 'e2e4' },
      { cp: 420, moves: 'b8c6' },
    );
    const broken = kept('broken', found.resign().entries, START + DAY).map((entry) =>
      // Nobody can go there.
      entry.kind === 'evaluation'
        ? { ...entry, found: entry.found.map((one) => ({ ...one, moves: 'e2e5' })) }
        : entry,
    );
    await here.add(gameWithBlunder('one', 0), broken, gameWithBlunder('two', 2, 2));
    const app = here.start();
    expect(await app.found()).toEqual(['one', 'two']);
    app.read();
    expect(await app.found()).toEqual(['one', 'two']);
    expect(app.read(), 'and nobody tries it over and over').toEqual([]);
  },
);

test.each<[string, (shelf: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) => void]>([
  ['has no room', (shelf) => vi.spyOn(shelf, 'setItem').mockImplementation(refuse)],
  [
    'refuses to keep anything',
    (shelf) => {
      for (const access of ['getItem', 'setItem', 'removeItem'] as const) {
        vi.spyOn(shelf, access).mockImplementation(refuse);
      }
    },
  ],
])(
  'if the browser %s, every game is read once each time that the app starts',
  async (name, limit) => {
    const here = browser(`limited, ${name}`);
    limit(here.shelf);
    await here.add(gameWithBlunder('one', 0));
    for (const app of [here.start(), here.start()]) {
      expect(await app.found()).toEqual(['one']);
      expect(await app.found()).toEqual(['one']);
      expect(app.read()).toEqual(['one']);
    }
  },
);

test('when there is something new in a game, but no room to say so, the app still looks again', async () => {
  const here = browser('full by now');
  const entries = gameWithBlunder('one', 0, 0, { isFoundLater: true });
  await here.add(entries.slice(0, -1));
  const { found } = here.start();
  expect(await found()).toEqual([]);
  vi.spyOn(here.shelf, 'setItem').mockImplementation(refuse);
  // It comes in another window.
  await here.add(entries);
  expect(await found()).toEqual(['one']);
});

const refuse = () => {
  throw new DOMException('There is no room', 'QuotaExceededError');
};

/** What the app remembers about a game, but this part of it is something else. */
const butWith = (part: object) => (text: string) =>
  JSON.stringify({ ...JSON.parse(text), ...part });

test.each([
  ['nonsense', () => 'nonsense'],
  ['nothing', () => 'null'],
  ['no list of blunders', butWith({ blunders: undefined })],
  ['a blunder without a position', butWith({ blunders: [{ time: 1 }] })],
  ['a blunder at no time', butWith({ blunders: [{ time: 'yesterday', position: '8/8' }] })],
  ['an opening without moves', butWith({ opening: {} })],
  ['chances that are no number', butWith({ opening: { moves: 'e2e4', chances: 'good' } })],
])('whatever else is in that place, the app looks again: %s', async (what, change) => {
  const here = browser(what);
  await here.add(gameWithBlunder('one', 0));
  await here.start().found();
  expect(here.remembered.size).toBe(1);
  for (const [key, text] of here.remembered) {
    expect(key, 'other websites may share this place').toMatch(/^freibauer\./);
    here.remembered.set(key, change(text));
  }
  const { found, read } = here.start();
  expect(await found()).toEqual(['one']);
  expect(read()).toEqual(['one']);
});

test('a storage that does not answer for a moment does not make blunders vanish', async () => {
  const here = browser('silent for a moment');
  await here.add(gameWithBlunder('one', 0));
  const { found } = here.start();
  silence(here.storage);
  expect(await found()).toEqual([]);
  vi.restoreAllMocks();
  expect(await found()).toEqual(['one']);
});

test('what comes to a game while somebody looks through it is not lost', async () => {
  const here = browser('meanwhile');
  const steps = gameWithBlunder('one', 0, 0, { isFoundLater: true }).map(told);
  const { found, games } = here.start();
  await games.record('one', steps.slice(0, -1));
  const { entriesOfEach } = games;
  vi.spyOn(games, 'entriesOfEach').mockImplementationOnce(async (ids) => {
    const all = await entriesOfEach.call(games, ids);
    await games.record('one', steps.slice(-1));
    return all;
  });
  await found();
  expect(await found()).toEqual(['one']);
});

test.each<[string, (storage: BrowserStorage) => void]>([
  ['is blocked', (storage) => vi.spyOn(storage, 'device').mockRejectedValue(new Error('Blocked'))],
  ['has no room', (storage) => vi.spyOn(storage.games, 'add').mockRejectedValue(new Error('Full'))],
])(
  'if the storage %s, no blunder vanishes, and what is new counts as well',
  async (name, limit) => {
    const here = browser(`storage ${name}`);
    await here.add(gameWithBlunder('one', 0));
    const steps = gameWithBlunder('two', 1, 1, { isFoundLater: true }).map(told);
    const { found, games } = here.start();
    await games.record('two', steps.slice(0, -1), START + DAY);
    expect(await found()).toEqual(['one']);
    limit(here.storage);
    await games.entriesOf('one');
    for (const game of ['one', 'two']) await games.record(game, steps.slice(-1));
    expect(games.notKept).toBe(true);
    expect(await found()).toEqual(['one', 'two']);
    expect(await found()).toEqual(['one', 'two']);
    // If the app ends now, all of that is lost, and nobody believes in it any more.
    expect(await here.start().found()).toEqual(['one']);
    vi.restoreAllMocks();
    expect(await found(), 'and if there is room again, it is kept').toEqual(['one', 'two']);
    expect(await here.start().found()).toEqual(['one', 'two']);
  },
);

test('an attempt is kept even if there is no room for the evaluation that the blunder comes from', async () => {
  const here = browser('room for an attempt');
  const { games } = here.storage;
  const { add } = games;
  vi.spyOn(games, 'add').mockImplementation(async (some) => {
    if ((some as KeptEntry[]).some(({ kind }) => kind === 'evaluation')) throw new Error('Full');
    await add.call(games, some);
  });
  const before = here.start();
  await before.games.record('one', gameWithBlunder('one', 0).map(told), START);
  expect(await before.found()).toEqual(['one']);
  await before.games.record('one', [told(tried(blunder('one', 0), true, 3))]);
  const { past } = here.start();
  expect(await past.look()).toMatchObject({ blunders: [], attempts: [{ solved: true }] });
  // The evaluation follows as soon as there is room.
  vi.restoreAllMocks();
  await before.games.catchUp();
  expect(await past.look()).toMatchObject({
    blunders: [{ game: 'one' }],
    attempts: [{ game: 'one', solved: true }],
  });
});

describe('what another window adds to a game', () => {
  const steps = gameWithBlunder('one', 0, 0, { isFoundLater: true }).map(told);

  /** In one window, the game is over. The storage does this when something else comes to it. */
  async function twoWindows(name: string, add: (write: () => Promise<void>) => Promise<void>) {
    const here = browser(name);
    const [one, other] = [here.start(), here.start()];
    await one.games.record('one', steps.slice(0, -1));
    const { games } = here.storage;
    const write = games.add.bind(games);
    vi.spyOn(games, 'add').mockImplementationOnce((some) => add(() => write(some)));
    return { one, other };
  }

  test('is not lost if somebody looks through the game before it is written', async () => {
    const { one, other } = await twoWindows('slow', async (write) => {
      expect(await other.found()).toEqual([]);
      await write();
    });
    await one.games.record('one', steps.slice(-1));
    expect(await other.found()).toEqual(['one']);
  });

  test('is not lost if it can only be written later', async () => {
    const { one, other } = await twoWindows('full', () => Promise.reject(new Error('Full')));
    await one.games.record('one', steps.slice(-1));
    expect(await other.found()).toEqual([]);
    await one.games.catchUp();
    expect(await other.found()).toEqual(['one']);
  });

  test('is not lost if the storage does not answer when somebody looks through the game', async () => {
    const here = browser('silent and shared');
    const [one, other] = [here.start(), here.start()];
    await one.games.record('one', steps.slice(0, -2));
    await other.games.entriesOf('one');
    await other.games.record('one', steps.slice(-2));
    silence(here.storage);
    expect(await one.found(), 'it only knows how the game has begun').toEqual([]);
    vi.restoreAllMocks();
    expect(await one.found()).toEqual(['one']);
  });
});

test('for a round, a blunder comes with all that it takes to look for a better move', async () => {
  const here = browser('recalled');
  await here.add(gameWithBlunder('one', 0), gameWithBlunder('two', 1, 1));
  const { past, read } = here.start();
  const { blunders } = await past.look();
  read();
  const [two, one] = await past.recall(blunders.toReversed());
  expect(read().toSorted()).toEqual(['one', 'two']);
  const expected = blunder('two', 1, 1);
  expect(two).toMatchObject({
    game: 'two',
    beginning: { opponent: { number: 3 }, strength: 1500 },
  });
  expect(two!.better.rest).toEqual(expected.better.rest);
  expect(two!.position).toBe(expected.position);
  expect(one).toMatchObject({ game: 'one', time: START });
});

test('one that is not in its game any more does not come again', async () => {
  const here = browser('not there any more');
  await here.add(gameWithBlunder('one', 0), gameWithBlunder('two', 1, 1));
  const { found, past } = here.start();
  const { blunders } = await past.look();
  const [one, two] = blunders;
  // Another version of the app has believed so.
  for (const [key, text] of here.remembered) {
    if (key.endsWith('one')) here.remembered.set(key, text.replace(/"time":\d+/, '"time":1'));
  }
  const [wrong] = (await past.look()).blunders;
  expect(wrong).toMatchObject({ game: 'one', time: 1 });
  expect(await past.recall([wrong!, two!])).toMatchObject([undefined, { game: 'two' }]);
  expect((await past.look()).blunders).toEqual([one, two]);
  expect(await found()).toEqual(['one', 'two']);
});

test('if the app ends while somebody reads in a file, the next one looks at these games again', async () => {
  const here = browser('ended early');
  const entries = gameWithBlunder('one', 0, 0, { isFoundLater: true });
  await here.add(entries.slice(0, -1));
  expect(await here.start().found()).toEqual([]);
  // The last thing that happens is that it is written.
  const { games } = here.storage;
  const { add } = games;
  const isWritten = new Promise<void>((done) => {
    vi.spyOn(games, 'add').mockImplementation(async (some) => {
      await add.call(games, some);
      if (some.length === 0) return;
      done();
      await new Promise(() => {});
    });
  });
  void here.add(entries);
  await isWritten;
  vi.restoreAllMocks();
  expect(await here.start().found()).toEqual(['one']);
});

test('a game whose beginning only a newer version of the app can read has none', async () => {
  const here = browser('newer');
  const [beginning, ...rest] = gameWithBlunder('newer', 0);
  await here.add([{ ...beginning!, version: 99 as 1 }, ...rest], gameWithBlunder('one', 1, 1));
  const { found, past } = here.start();
  expect(await found()).toEqual(['one']);
  expect(await past.recall([blunder('newer', 0)])).toEqual([undefined]);
});

describe('how the games of a player have begun', () => {
  const short = (moves: string, player: Color = 'white') => play(begin(player), moves).resign();
  const sicilian = kept('sicilian', short('e2e4 c7c5', 'black').entries, START + DAY);
  const english = kept('english', short('c2c4 e7e5').entries, START + 2 * DAY);

  /** As far as it is known by now */
  async function begun({ games, past }: ReturnType<ReturnType<typeof browser>['start']>) {
    for await (const { known } of past.openings((await games.list()).games)) {
      return Object.fromEntries([...known].map(([game, { moves }]) => [game, moves]));
    }
  }

  /** Which games it knows, every time that it says something, and why others are missing. */
  async function said(answers: ReturnType<PastBlunders['openings']>) {
    const all: unknown[] = [];
    for await (const { known, missing } of answers)
      all.push([[...known.keys()].toSorted(), missing]);
    return all;
  }

  /** So many games, one on each day */
  const many = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      kept(`${10 + i}`, short('e2e4 c7c5').entries, START + (i + 1) * DAY),
    );
  const idsOf = (games: RecordedEntry[][]) => games.map(([beginning]) => beginning!.game);

  test('is there for every one that is over, also if it comes from a file', async () => {
    const here = browser('openings');
    const running = kept('running', play(begin('white'), 'd2d4').entries, START + 3 * DAY);
    await here.add(gameWithBlunder('one', 0), sicilian, english, running);
    const app = here.start();
    await app.games.keep('elsewhere', readIn(inFile({}, '1. d4 d5 1-0'), 'black'), START);
    const [{ entries }] = [Game.of(gameWithBlunder('one', 0))];
    const moves = entries.flatMap((entry) => (entry.kind === 'move' ? entry.move : []));
    expect(await begun(app)).toEqual({
      one: moves.join(' '),
      sicilian: 'e2e4 c7c5',
      english: 'c2c4 e7e5',
      elsewhere: 'd2d4 d7d5',
    });
    app.read();
    const again = here.start();
    expect(await begun(again)).toEqual(await begun(app));
    expect([...app.read(), ...again.read()], 'and that is remembered').toEqual([]);
  });

  test('counts as well if it cannot be remembered', async () => {
    const here = browser('openings, no room');
    vi.spyOn(here.shelf, 'setItem').mockImplementation(refuse);
    const silent = here.start();
    vi.spyOn(silent.games, 'isWritten').mockReturnValue(false);
    await here.add(sicilian);
    expect(await begun(silent)).toEqual({ sicilian: 'e2e4 c7c5' });
  });

  /** What the first version of the app has remembered: nothing about the opening. */
  function forgetOpenings({ remembered }: ReturnType<typeof browser>) {
    for (const [key, text] of remembered) {
      const { opening, ...rest } = JSON.parse(text);
      expect(opening).toBeDefined();
      remembered.set(key, JSON.stringify(rest));
    }
  }

  test('is found out if the app has only looked for blunders before', async () => {
    const here = browser('openings, before');
    await here.add(gameWithBlunder('one', 0), sicilian);
    await here.start().found();
    forgetOpenings(here);
    const app = here.start();
    expect(await begun(app)).toMatchObject({ sicilian: 'e2e4 c7c5' });
    expect(app.read().toSorted()).toEqual(['one', 'sicilian']);
  });

  test('comes later for all but the latest ten, and somebody can wait for that', async () => {
    const here = browser('openings of many');
    const games = many(25);
    const ids = idsOf(games);
    await here.add(gameWithBlunder('one', 0), ...games);
    const before = here.start();
    const { games: list } = await before.games.list();
    await said(before.past.openings(list));
    forgetOpenings(here);
    const { past, found } = here.start();
    const answers = past.openings(list);
    const { value: first } = await answers.next();
    expect([...first!.known.keys()].toSorted()).toEqual(ids.slice(-10));
    expect(first!.missing).toBe('toCome');
    // Meanwhile, the blunder of the first game is still there.
    expect(await found()).toEqual(['one']);
    expect(await said(answers)).toEqual([[[...ids, 'one'], undefined]]);
  });

  test('nobody waits for what another version of the app has found before', async () => {
    const here = browser('openings, another version');
    await here.add(...many(12));
    const before = here.start({ version: 'one' });
    const { games: list } = await before.games.list();
    await said(before.past.openings(list));
    // From here on, it takes forever.
    const { past } = here.start({ version: 'two', rest: () => new Promise(() => {}) });
    expect(await said(past.openings(list))).toEqual([[idsOf(many(12)), undefined]]);
  });

  test('a game that comes in while the app looks through others does not count as unreadable', async () => {
    const here = browser('openings, and one more');
    await here.add(...many(3));
    const before = here.start({ version: 'one' });
    await said(before.past.openings((await before.games.list()).games));
    await here.add(...many(14).slice(3));
    const { rest, rests, goOn } = resting();
    const { past, games } = here.start({ version: 'two', rest });
    const old = past.openings((await games.list()).games);
    expect((await old.next()).value!.known.size).toBe(13);
    await goOn();
    await rests();
    // By now it knows all of them, and only looks again at what the other version has found.
    await here.add(...many(15).slice(-1));
    const now = past.openings((await games.list()).games);
    expect((await now.next()).value!.known.size).toBe(14);
    for (let i = 0; i < 3; i++) await goOn();
    expect(await Promise.all([said(old), said(now)])).toEqual([
      [[idsOf(many(14)), undefined]],
      [[idsOf(many(15)), undefined]],
    ]);
  });

  test('everybody hears about all of their games, even if others are asking with fewer', async () => {
    const here = browser('openings, three lists');
    const { past, games } = here.start();
    const lists: Summary[][] = [];
    for (const game of many(3)) {
      await here.add(game);
      lists.push((await games.list()).games);
    }
    expect(await Promise.all(lists.map((list) => said(past.openings(list))))).toEqual([
      [[['10'], undefined]],
      [[['10', '11'], undefined]],
      [[['10', '11', '12'], undefined]],
    ]);
  });

  describe('if some games cannot be read', () => {
    /** So many times, the storage does not answer when somebody asks for one of these games. */
    function fail({ games }: BrowserStorage, ids: string[], times = Infinity) {
      const { read } = games;
      vi.spyOn(games, 'read').mockImplementation((which) =>
        ids.some((id) => which.values.includes(id)) && times-- > 0
          ? Promise.reject(new Error('Busy'))
          : read.call(games, which),
      );
    }

    test('they get another chance', async () => {
      const here = browser('openings, busy');
      await here.add(...many(3));
      const { past, games } = here.start();
      const { games: list } = await games.list();
      fail(here.storage, ['11'], 1);
      expect(await said(past.openings(list))).toEqual([[idsOf(many(3)), undefined]]);
    });

    test('and if there are many of them, somebody can wait for the rest once more', async () => {
      const here = browser('openings, busy with many');
      await here.add(...many(25));
      const { past, games } = here.start();
      const { games: list } = await games.list();
      // The app reads ten games at once, and gets none of them if one is broken.
      fail(here.storage, ['30', '20'], 2);
      const [oldest, latest] = [many(5), many(25).slice(-10)];
      expect(await said(past.openings(list))).toEqual([
        [[], 'toCome'],
        [idsOf([...oldest, ...latest]), 'toCome'],
        [idsOf(many(25)), undefined],
      ]);
    });

    test('it says so in the end, and never asks again', async () => {
      const here = browser('openings, broken');
      await here.add(...many(14));
      const { past, games, read } = here.start();
      const { games: list } = await games.list();
      fail(here.storage, ['20']);
      const others = idsOf(many(4));
      expect(await said(past.openings(list))).toEqual([
        [[], 'toCome'],
        [others, 'unreadable'],
      ]);
      expect(read().filter((id) => id === '20')).toHaveLength(2);
    });

    test('nobody rests for them', async () => {
      const here = browser('openings, silent');
      await here.add(...many(25));
      const { past, games } = here.start({ rest: () => new Promise(() => {}) });
      const { games: list } = await games.list();
      silence(here.storage);
      expect((await said(past.openings(list))).at(-1)).toEqual([[], 'unreadable']);
    });
  });
});
