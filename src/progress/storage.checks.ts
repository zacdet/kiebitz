import type { Color } from 'chessops/types';
import type { Entry, Envelope, KeptEntry, RecordedEntry } from '../game/entry';
import { Game } from '../game/game';
import { keptGame } from '../game/kept';
import { summarize } from '../game/summary';
import type { Dialogs } from './dialogs';
import type { Flaw } from './flaw';
import { Progress } from './progress';
import type { NewResult, Result } from './result';
import { countSolved } from './solved';
import type { GameStorage, Kept, ProgressStorage } from './storage';

/** Opens the storage of a device, empty at first. The same name leads to the same place again. */
type Open = (device: string) => ProgressStorage;

/**
 * What every storage has to do, whichever form of the app it belongs to. The checks throw where it
 * does not. They need nothing else, so they run wherever the storage does: in Node, in a browser
 * and in the window of the Mac app.
 */
export const checks: Record<string, (open: Open) => Promise<void>> = {
  'what was recorded is still there after a restart': async (open) => {
    const before = start(open('here'));
    await before.record(attempt('one', true), 1);
    await before.record(attempt('two', false), 2);
    const results = await before.results();
    equal(names(results), ['one', 'two']);
    equal(await start(open('here')).results(), results);
  },

  'every step of a game is still there after a restart, in the order in which it came': async (
    open,
  ) => {
    const game = played('g1');
    const before = start(open('here'));
    await before.games.record('one', game.slice(0, 1), 1000);
    await before.games.record('one', game.slice(1, 4), 2000);
    // The clock was put back.
    await before.games.record('one', game.slice(4), 500);
    const entries = await start(open('here')).games.entriesOf('one');
    equal(entries.map(told), game);
    equal(await before.games.entriesOf('one'), entries);
    const envelope = { version: 1, game: 'one', device: await open('here').device() };
    for (const [i, entry] of entries.entries()) {
      equal({ ...entry, ...envelope }, entry);
      equal(i === 0 || entry.time > entries[i - 1]!.time, true);
    }
    equal(predecessors(entries), [undefined, 0, 1, 2, 3, 4, 5, 6, 7]);
  },

  'whoever asks while something is being recorded gets it as well': async (open) => {
    const drawer = new Drawer();
    const here = start(open('here'), drawer);
    const recorded = here.record(attempt('one'), 1);
    equal(names(await here.results()), ['one']);
    await recorded;

    void here.record(attempt('two'), 2);
    await here.save();
    equal(names(JSON.parse(drawer.file ?? '').results).sort(), ['one', 'two']);

    const game = played('g1');
    void here.games.record('one', game, 3);
    equal((await everything(here.games)).length, game.length);
  },

  'two windows keep what is recorded in both of them at once': async (open) => {
    const windows = [start(open('here')), start(open('here'))] as const;
    const puzzles = ['a', 'b', 'c', 'd', 'e', 'f'];
    await Promise.all(puzzles.map((name, i) => windows[i % 2 ? 0 : 1].record(attempt(name), i)));
    for (const window of windows) equal(names(await window.results()), puzzles);
  },

  'two windows keep what happens in the games of both of them at once': async (open) => {
    const [one, other] = [start(open('here')), start(open('here'))];
    const games = { one: played('g1'), other: played('g2') };
    await Promise.all([
      one.games.record('one', games.one.slice(0, 2), 1),
      other.games.record('other', games.other, 1),
      one.games.record('one', games.one.slice(2), 1),
    ]);
    for (const window of [one, other]) {
      for (const [id, game] of Object.entries(games)) {
        equal((await window.games.entriesOf(id)).map(told), game);
      }
    }
  },

  'what somebody knows already can be left out, but never anything else': async (open) => {
    const { results } = JSON.parse(firstFile);
    await open('here').add(results.slice(1));
    const [, second, ...others] = results;
    const known = new Set([second.id, 'an id from somewhere else']);
    const ids = (await open('here').read(known)).map(({ id }) => id);
    equal(
      ids.filter((id) => id !== second.id).sort(),
      others.map(({ id }: Result) => id),
    );
  },

  'a window that stays open gets to know what another one adds': async (open) => {
    const [one, other] = [start(open('here'), new Drawer(firstFile)), start(open('here'))];
    const { results } = JSON.parse(firstFile);
    await other.record(attempt('before'), 1);
    equal(names(await other.results()), ['before']);
    await one.readIn();
    equal((await other.results()).slice(1), results);
    await one.record(attempt('after'), results.at(-1).time + 1);
    equal(names((await other.results()).slice(-1)), ['after']);
    equal(await other.results(), await one.results());
  },

  'every place has an id of its own that stays the same': async (open) => {
    const [here, again, there] = await Promise.all(
      ['here', 'here', 'there'].map((device) => open(device).device()),
    );
    equal([typeof here, again, await open('here').device()], ['string', here, here]);
    equal(here === there, false);
  },

  'what was saved can be read in somewhere else': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    await here.record(attempt('one', true), 1);
    await here.record(attempt('two', false), 2);
    await here.save();
    equal(await there.readIn(), { results: 2, games: 0 });
    equal(await there.results(), await here.results());
  },

  'reading the same file in twice changes nothing': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    await here.record(attempt('one'), 1);
    await here.save();
    equal(await there.readIn(), { results: 1, games: 0 });
    const results = await there.results();
    equal(await there.readIn(), { results: 0, games: 0 });
    equal(await there.results(), results);
    equal(await here.readIn(), { results: 0, games: 0 });
    equal(await here.results(), results);
  },

  'games are saved and read in together with the results, and twice changes nothing': async (
    open,
  ) => {
    const drawer = new Drawer(firstFileWithGames);
    const here = start(open('here'), drawer);
    equal(await here.readIn(), { results: 1, games: 2 });
    equal(await here.readIn(), { results: 0, games: 0 });
    const file = JSON.parse(firstFileWithGames);
    for (const game of ['g1', 'g2']) {
      const entries = file.entries.filter((entry: KeptEntry) => entry.game === game);
      equal(await here.games.entriesOf(game), entries);
    }
    await here.save();
    const saved = JSON.parse(drawer.file ?? '');
    equal({ ...saved, entries: saved.entries.toSorted(byId) }, file);
  },

  'a game goes on somewhere else and comes back': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    const game = played('g1');
    await here.games.record('one', game.slice(0, 3), 1000);
    await here.save();
    equal(await there.readIn(), { results: 0, games: 1 });

    // The clock is slow there.
    await there.games.entriesOf('one');
    await there.games.record('one', game.slice(3), 10);
    await there.games.record('other', played('g2'), 2000);
    await there.save();
    equal(await here.readIn(), { results: 0, games: 2 });
    equal((await here.games.entriesOf('one')).map(told), game);
    for (const id of ['one', 'other']) {
      equal(await here.games.entriesOf(id), await there.games.entriesOf(id));
    }
    equal(await here.readIn(), { results: 0, games: 0 });
  },

  'a game tells whether two devices took turns or went on without each other': async (open) => {
    const game = played('g1');
    const playOn = async (name: string, inTurn: boolean) => {
      const drawer = new Drawer();
      const here = start(open(`here, ${name}`), drawer);
      const there = start(open(`there, ${name}`), drawer);
      await here.games.record('one', game.slice(0, 3), 1000);
      await here.save();
      await there.readIn();
      await there.games.entriesOf('one');
      await there.games.record('one', game.slice(3, 5), 2000);
      await there.save();
      if (inTurn) await here.readIn();
      await here.games.entriesOf('one');
      await here.games.record('one', game.slice(6, 8), 3000);
      await here.readIn();
      return here.games.entriesOf('one');
    };
    const [inTurn, apart] = [await playOn('in turn', true), await playOn('apart', false)];
    equal(predecessors(inTurn), [undefined, 0, 1, 2, 3, 4, 5]);
    equal(predecessors(apart), [undefined, 0, 1, 2, 3, 2, 5]);
    // Nothing else gives it away.
    const others = (entries: RecordedEntry[]) => entries.map((entry) => [entry.time, told(entry)]);
    equal(others(inTurn), others(apart));
  },

  'it tells the same about two windows, even if the clock is slow': async (open) => {
    const game = played('g1');
    const playOn = async (name: string, inTurn: boolean) => {
      const [one, other] = [start(open(name)), start(open(name))];
      await one.games.record('one', game.slice(0, 3), 1000);
      await other.games.entriesOf('one');
      await one.games.record('one', game.slice(3, 4), 10);
      if (inTurn) await other.games.entriesOf('one');
      await other.games.record('one', game.slice(6, 7), 10);
      return one.games.entriesOf('one');
    };
    equal(predecessors(await playOn('in turn', true)), [undefined, 0, 1, 2, 3]);
    equal(predecessors(await playOn('apart', false)), [undefined, 0, 1, 2, 2]);
  },

  'all games can be listed, the latest first, with how each of them has ended': async (open) => {
    const here = start(open('here'), new Drawer(firstFileWithGames));
    equal((await here.games.list()).games, []);
    await here.readIn();
    await here.games.record('new', played('g1').slice(0, 2), 1798450000000);
    const { games: list } = await start(open('here')).games.list();
    equal(
      list.map(({ id, time, end }) => [id, time, end?.by, end?.winner]),
      [
        ['new', 1798450000000, undefined, undefined],
        ['g2', 1798444800000, 'abandoned', undefined],
        ['g1', 1798443600000, 'checkmate', 'black'],
      ],
    );
    equal(
      list.map(({ beginning }) => told(beginning)),
      [played('g1')[0], played('g2')[0], played('g1')[0]],
    );
  },

  'attempts at blunders come from all games, in the order in which they happened': async (open) => {
    const here = start(open('here'), new Drawer(firstFileWithGames));
    await here.readIn();
    equal(await here.games.attempts(), []);
    const [missed, solved] = JSON.parse(firstAttempts).map(told);
    for (const game of ['g1', 'g2']) await here.games.entriesOf(game);
    await here.games.record('g2', [solved], 1798962200000);
    await here.games.record('g1', [missed], 1798702900000);
    for (const window of [here, start(open('here'))]) {
      equal(
        (await window.games.attempts()).map((attempt) => [
          attempt.game,
          attempt.time,
          told(attempt),
        ]),
        [
          ['g1', 1798702900000, missed],
          ['g2', 1798962200000, solved],
        ],
      );
    }
  },

  'several games can be read at once, and each of them is the same as alone': async (open) => {
    const { entries } = JSON.parse(firstFileWithGames);
    // The ids of some of them begin alike.
    await open('here').games.add([...entries, ...copiesOf(entries, 12)]);
    // Of this one, a move is missing.
    const { id: missing } = entries[3];
    const left = copiesOf(entries, 13).slice(-entries.length);
    await open('here').games.add(left.filter(({ id }) => !id.startsWith(missing)));
    const here = start(open('here'));
    const ids = ['g1 of 1', 'g2', 'g1 of 11', 'g1 of 12', 'nowhere', 'g1'];
    const { entries: games } = await here.games.entriesOfEach(ids);
    equal(
      games.map((game) => game.length),
      [9, 3, 9, 3, 0, 9],
    );
    for (const [i, id] of ids.entries()) {
      equal(games[i], await start(open('here')).games.entriesOf(id));
    }
    // Whoever has read a game like this can go on with it.
    await here.games.record('g1', [JSON.parse(firstAttempts).map(told)[0]], 1798702900000);
    equal(predecessors(await here.games.entriesOf('g1')).slice(-2), [7, 8]);
  },

  'without a file nothing happens': async (open) => {
    const here = start(open('here'));
    equal([await here.readIn()], [undefined]);
    equal(await here.results(), []);
  },

  'two devices get to the same numbers, in both directions': async (open) => {
    const [ours, theirs] = [new Drawer(), new Drawer()];
    const [here, there] = [start(open('here'), ours), start(open('there'), theirs)];
    await here.record(attempt('on both'), 1);
    await here.save();
    theirs.file = ours.file;
    await there.readIn();

    await here.record(attempt('here'), 2);
    await there.record(attempt('there'), 2);
    await there.record(attempt('there', false), 3);
    await here.save();
    await there.save();
    [ours.file, theirs.file] = [theirs.file, ours.file];
    equal(await here.readIn(), { results: 2, games: 0 });
    equal(await there.readIn(), { results: 1, games: 0 });
    equal(await here.results(), await there.results());
    equal(countSolved(await here.results(), new Date(3)), { today: 3, total: 3 });
  },

  'a result never changes, whatever a file says about it': async (open) => {
    const file = JSON.parse(firstFile);
    const [first, ...others] = file.results;
    const changed = { ...first, solved: !first.solved };
    const drawer = new Drawer(firstFile);
    const here = start(open('here'), drawer);
    await here.readIn();
    drawer.file = JSON.stringify({ ...file, results: [changed, ...others] });
    equal(await here.readIn(), { results: 0, games: 0 });
    equal(await here.results(), file.results);
  },

  'adding leaves what is already there as it is': async (open) => {
    const [first, second] = JSON.parse(firstFile).results;
    await open('here').add([first]);
    await open('here').add([{ ...first, solved: !first.solved }, second]);
    equal(await start(open('here')).results(), [first, second]);
  },

  'an entry of a game never changes either, and twice in a file it counts once': async (open) => {
    const file = JSON.parse(firstFileWithGames);
    const entries = file.entries.filter((entry: KeptEntry) => entry.game === 'g1');
    const drawer = new Drawer(JSON.stringify({ ...file, entries: [...entries, ...entries] }));
    const here = start(open('here'), drawer);
    equal(await here.readIn(), { results: 1, games: 1 });
    const changed = entries.map((entry: KeptEntry) => ({ ...entry, time: entry.time + 1 }));
    drawer.file = JSON.stringify({ ...file, entries: changed });
    equal(await here.readIn(), { results: 0, games: 0 });
    await open('here').games.add(changed);
    equal(await start(open('here')).games.entriesOf('g1'), entries);
  },

  'a result that is in a file twice counts once': async (open) => {
    const file = JSON.parse(firstFile);
    const twice = { ...file, results: [...file.results, ...file.results] };
    const here = start(open('here'), new Drawer(JSON.stringify(twice)));
    equal(await here.readIn(), { results: file.results.length, games: 0 });
    equal(await here.results(), file.results);
  },

  'a file can be read in again before the first time is over': async (open) => {
    const here = start(open('here'), new Drawer(firstFileWithGames));
    equal(await Promise.all([here.readIn(), here.readIn()]), [
      { results: 1, games: 2 },
      { results: 0, games: 0 },
    ]);
  },

  'whoever saves while files are being read in gets all of them as well': async (open) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    // So many that they do not come in all at once
    const many = copiesOf(entries, 30);
    const { results } = JSON.parse(firstFile);
    const drawer = new Drawer();
    const here = start(open('here'), drawer);
    for (const content of [JSON.stringify({ ...file, entries: many }), firstFile]) {
      drawer.file = content;
      await new Promise<void>((begin) => void here.readIn(begin));
    }
    await here.save();
    const saved = JSON.parse(drawer.file ?? '');
    equal(saved.entries.toSorted(byId), many.toSorted(byId));
    equal(saved.results.toSorted(byId), [...file.results, ...results].toSorted(byId));
  },

  'if the room runs out, each game of a file is there as a whole or not at all': async (open) => {
    const { entries }: { entries: KeptEntry[] } = JSON.parse(firstFileWithGames);
    const all = [...entries, ...gamesWithHalts, ...copiesOf(entries, 5)];
    // The first game has begun here already. So the file goes on with it.
    const begun = all.slice(0, 3);
    // Some of the games go on in the next part of the file.
    const parts = Array.from({ length: Math.ceil(all.length / 20) }, (_, i) =>
      all.slice(20 * i, 20 * (i + 1)),
    );
    for (let room = 0, fits = false; !fits; room++) {
      const device = `room for ${room}`;
      await open(device).games.add(begun);
      const full = start(withRoomFor(room, open(device)));
      fits = await full.games.add(parts).then(
        () => true,
        () => false,
      );
      const here = start(open(device));
      const { games: list } = await here.games.list({ withHalts: true });
      const missing: string[] = [];
      for (const [id, game] of Map.groupBy(all, ({ game }) => game)) {
        const kept = await here.games.entriesOf(id);
        if (kept.length < game.length) missing.push(id);
        const listed = list.filter((one) => one.id === id);
        if (listed[0]) equal(kept, id === 'g1' && missing.includes(id) ? begun : game);
        // Whoever makes a list does not get to see everything, but it says the same.
        equal(listed, summarize(kept));
      }
      // Whoever does not hear that something went wrong has all of them.
      if (fits) equal(missing, []);
      // Now there is room again.
      equal(await here.games.add(parts), missing.length);
      equal((await everything(open(device).games)).toSorted(byId), all.toSorted(byId));
    }
  },

  'what is left of a game without its beginning does not count, but it is saved': async (open) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    // This is what stays if a file was not read in to its end.
    const left = entries.filter(({ kind }: KeptEntry) => kind === 'move');
    await open('here').games.add(left);
    const drawer = new Drawer();
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    equal((await here.games.list()).games, []);
    await here.save();
    equal(JSON.parse(drawer.file ?? '').entries.toSorted(byId), left.toSorted(byId));
    equal(await there.readIn(), { results: 0, games: 0 });
    equal((await there.games.list()).games, []);

    // The rest may still come, and in any order.
    drawer.file = firstFileWithGames;
    equal(await there.readIn(), { results: file.results.length, games: 2 });
    equal((await everything(open('there').games)).toSorted(byId), entries.toSorted(byId));
  },

  'if an older file follows one that broke off, a game is as it was at some time': async (open) => {
    for (const whole of [wholeGame, ...gamesOf(gamesWithHalts)]) {
      const file = oneByOne(whole);
      for (let room = 0; room < file.length; room++) {
        const device = `${whole[0]!.game}, room for ${room}`;
        await breakOff(file, room, open(device));
        const here = start(open(device));
        // Somebody may have saved it several times.
        for (const length of [1, 3, 5, 7]) {
          await here.games.add([whole.slice(0, length)]);
          const kept = await here.games.entriesOf(whole[0]!.game);
          equal(kept, whole.slice(0, Math.max(kept.length, length)));
          // The list does not look at the board, but it says the same about the end.
          const { games: list } = await here.games.list({ withHalts: true });
          equal([list[0]?.end?.by], [Game.of(kept).end?.by]);
          equal(list, summarize(kept));
        }
        await here.games.add(file);
        equal(await here.games.entriesOf(whole[0]!.game), whole);
      }
    }
  },

  'whoever goes on with such a game goes on from what is on the board': async (open) => {
    await breakOff(newerFile, newerFile.length - 1, open('here'));
    const before = start(open('here'));
    await before.games.add([wholeGame.slice(0, 3)]);
    const kept = await before.games.entriesOf('g1');
    equal(kept.length < wholeGame.length, true);
    const next = played('g1').slice(6, 8);
    for (const now of [wholeGame.at(-1)!.time + 1000, 10]) {
      const known = await before.games.entriesOf('g1');
      await before.games.record('g1', next, now);
      const after = await start(open('here')).games.entriesOf('g1');
      equal(after.map(told), [...known.map(told), ...next]);
      equal(predecessors(after).slice(-2), [known.length - 1, known.length]);
    }
  },

  'two windows can read the same file in at once': async (open) => {
    const drawer = new Drawer(firstFile);
    const [one, other] = [start(open('here'), drawer), start(open('here'), drawer)];
    await Promise.all([one.readIn(), other.readIn(), one.record(attempt('meanwhile'), 1)]);
    equal((await one.results()).length, JSON.parse(firstFile).results.length + 1);
    equal(await other.results(), await one.results());
  },

  'if one of several results cannot be kept, none of them is': async (open) => {
    const [first] = JSON.parse(firstFile).results;
    const impossible = {
      get id(): string {
        throw new Error('This cannot be kept');
      },
    } as Result;
    const added = await open('here')
      .add([first, impossible])
      .catch(() => 'refused');
    equal(added, 'refused');
    equal(await open('here').read(), []);
  },

  'a broken file changes nothing': (open) => cannotBeReadIn(open, brokenFiles(), 'broken'),

  'a file from a newer version changes nothing': (open) =>
    cannotBeReadIn(open, newerFiles(), 'newer'),

  'a file from the first version can still be read in': async (open) => {
    const { results } = JSON.parse(firstFile);
    const here = start(open('here'), new Drawer(firstFile));
    equal(await here.readIn(), { results: results.length, games: 0 });
    equal(await here.results(), results);
  },

  'what a newer version has added to a result is kept': async (open) => {
    const file = JSON.parse(firstFile);
    file.results[0].hints = 2;
    file.results[0].puzzle.themes = ['fork'];
    const drawer = new Drawer(JSON.stringify(file));
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    await here.readIn();
    drawer.file = undefined;
    await here.save();
    await there.readIn();
    equal(await there.results(), file.results);
  },

  'what a newer version has added to an entry of a game is kept as well': async (open) => {
    const file = JSON.parse(firstFileWithGames);
    const game = file.entries.filter((entry: KeptEntry) => entry.game === 'g1');
    game[0].opponent.rating = 1500;
    game[1].hints = 2;
    const drawer = new Drawer(JSON.stringify(file));
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    await here.readIn();
    drawer.file = undefined;
    await here.save();
    await there.readIn();
    equal(await there.games.entriesOf('g1'), game);
  },

  'a halt that only a newer version understands can be read in and saved, letter by letter': async (
    open,
  ) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    const [, halt] = JSON.parse(firstHalt);
    const reason = {
      kind: 'fork',
      says: 'forks',
      pieces: ['knight', 'queen', 'rook'],
      marks: [{ kind: 'line', squares: [42, 59] }],
    };
    const newer = [{ lost: reason }, { missed: reason }, { cost: 'tempo' }];
    const halts = newer.map((changes, i) => ({ ...halt, ...changes, id: `h${i}`, after: 'e9' }));
    const drawer = new Drawer(JSON.stringify({ ...file, entries: [...entries, ...halts] }));
    const here = start(open('here'), drawer);
    // One damaged entry, and it would refuse the whole file.
    equal(await here.readIn(), { results: 1, games: 2 });
    equal((await here.games.entriesOf('g1')).slice(-3), halts);
    await here.save();
    const isMissing = (halt: object) => !drawer.file?.includes(JSON.stringify(halt));
    equal(halts.filter(isMissing), []);
  },

  'halts and attempts at blunders get to another device, and twice changes nothing': async (
    open,
  ) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    const attempts = JSON.parse(firstAttempts);
    // The clock of a browser is coarse, so a move may seem to take no time.
    const atOnce = { ...attempts[1], id: 'm3', after: 'm2', duration: 0 };
    const added = [...JSON.parse(firstHalt), ...attempts, atOnce];
    const drawer = new Drawer(JSON.stringify({ ...file, entries: [...entries, ...added] }));
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    equal(await here.readIn(), { results: 1, games: 2 });
    equal((await here.games.entriesOf('g1')).slice(-added.length), added);
    drawer.file = undefined;
    await here.save();
    equal(await there.readIn(), { results: 1, games: 2 });
    equal(await there.readIn(), { results: 0, games: 0 });
    equal((await start(open('there')).games.entriesOf('g1')).slice(-added.length), added);
  },

  'a game that was played elsewhere gets to another device, and twice changes nothing': async (
    open,
  ) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    const readIn = JSON.parse(firstReadIn);
    const drawer = new Drawer(JSON.stringify({ ...file, entries: [...entries, ...readIn] }));
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    equal(await here.readIn(), { results: 1, games: 3 });
    drawer.file = undefined;
    await here.save();
    equal(await there.readIn(), { results: 1, games: 3 });
    equal(await there.readIn(), { results: 0, games: 0 });
    equal(await start(open('there')).games.entriesOf('r1'), readIn);
    const [listed] = (await there.games.list()).games;
    equal([listed!.id, listed!.beginning, listed!.end], ['r1', readIn.at(-1), readIn.at(-2)]);
  },

  'a game that was played elsewhere is there only once, however often somebody reads it in': async (
    open,
  ) => {
    const here = start(open('here'));
    await here.games.keep('r1', elsewhere, 1000);
    const entries = await start(open('here')).games.entriesOf('r1');
    equal(entries.map(told), elsewhere);
    equal(predecessors(entries), [undefined, 0, 1, 2, 3]);
    // If these ever changed, whoever knows the game already would get all of its moves once more.
    equal(
      entries.slice(0, -1).map(({ id }) => id),
      [
        '20ad0e53790eaf7a6596f9bae3144f8e',
        'ecb60e9906602a63931bc83343a572f7',
        '7c587a3929dcf3f6da15d063917447d8',
        'ab3a5f721f1018f46ab7f109c67edf12',
      ],
    );
    // Only its beginning says when that was. All the others are the same wherever somebody does it.
    equal(
      entries.map(({ time }) => time),
      [0, 1, 2, 3, 1000],
    );
    for (const window of [here, start(open('here'))]) {
      await window.games.keep('r1', elsewhere, 2000);
      equal(await window.games.entriesOf('r1'), entries);
    }
    equal((await everything(open('here').games)).length, elsewhere.length);
  },

  'the same goes for two devices, and each gets what the other one has found out about it': async (
    open,
  ) => {
    const [ours, theirs] = [new Drawer(), new Drawer()];
    const [here, there] = [start(open('here'), ours), start(open('there'), theirs)];
    const [evaluation] = JSON.parse(firstHalt).map(told);
    const [attempt] = JSON.parse(firstAttempts).map(told);
    await here.games.keep('r1', elsewhere, 1000);
    await here.games.record('r1', [evaluation], 2000);
    await there.games.keep('r1', elsewhere, 5000);
    await there.games.record('r1', [attempt], 6000);
    await here.save();
    await there.save();
    [ours.file, theirs.file] = [theirs.file, ours.file];
    for (const window of [here, there]) {
      equal(await window.readIn(), { results: 0, games: 1 });
      const all = [...elsewhere, evaluation, elsewhere.at(-1), attempt];
      equal((await window.games.entriesOf('r1')).map(told), all);
      equal((await window.games.list()).games.length, 1);
      equal((await window.games.attempts()).map(told), [attempt]);
    }
  },

  'whoever reads in a game once more for the other side has that one from then on': async (
    open,
  ) => {
    const drawer = new Drawer();
    const here = start(open('here'), drawer);
    await here.games.keep('r1', elsewhere, 1000);
    equal(await sideIn(here), ['white', 1480, 1000]);
    // The clock was put back.
    await here.games.keep('r1', readInAs('black', 1500), 10);
    for (const window of [here, start(open('here'))]) {
      equal(await sideIn(window), ['black', 1500, 1001]);
    }
    // That they are stronger by now is no reason to begin once more, nor to do so with that side.
    await here.games.keep('r1', readInAs('black', 1600), 2000);
    equal((await here.games.entriesOf('r1')).length, elsewhere.length + 1);
    await here.games.keep('r1', readInAs('white', 1700), 3000);
    equal(await sideIn(here), ['white', 1480, 1000]);

    await here.save();
    const there = start(open('there'), drawer);
    equal(await there.readIn(), { results: 0, games: 1 });
    equal(await sideIn(there), ['white', 1480, 1000]);
  },

  'if two devices disagree about that, both come to the same': async (open) => {
    const [ours, theirs] = [new Drawer(), new Drawer()];
    const [here, there] = [start(open('here'), ours), start(open('there'), theirs)];
    const [evaluation] = JSON.parse(firstHalt).map(told);
    const exchange = async () => {
      await here.save();
      await there.save();
      [ours.file, theirs.file] = [theirs.file, ours.file];
      await here.readIn();
      await there.readIn();
      equal(
        (await here.games.entriesOf('r1')).map(told),
        (await there.games.entriesOf('r1')).map(told),
      );
      return [await sideIn(here), await sideIn(there)];
    };
    await here.games.keep('r1', readInAs('black', 1400), 1000);
    await here.games.record('r1', [evaluation], 2000);
    await there.games.keep('r1', readInAs('white', 1500), 5000);
    equal(await exchange(), Array(2).fill(['white', 1500, 5000]));
    await there.games.keep('r1', readInAs('black', 1600), 6000);
    equal(await exchange(), Array(2).fill(['black', 1400, 1000]));
    await here.games.keep('r1', readInAs('white', 1700), 7000);
    equal(await exchange(), Array(2).fill(['white', 1500, 5000]));
  },

  'if only the moves of such a game could be kept, it does not count until it is read in again':
    async (open) => {
      await start(open('there')).games.keep('r1', elsewhere, 1000);
      const all = (await everything(open('there').games)) as KeptEntry[];
      await open('here').games.add(all.filter(({ kind }) => !['end', 'beginning'].includes(kind)));
      const here = start(open('here'));
      equal((await here.games.list()).games, []);
      equal(await keptGame(here.games, 'r1'), undefined);
      await here.games.keep('r1', elsewhere, 2000);
      for (const window of [here, start(open('here'))]) {
        equal((await window.games.entriesOf('r1')).map(told), elsewhere);
        equal((await window.games.list()).games.length, 1);
      }
    },

  'what this version cannot read does not count, and is only saved if a newer one can': async (
    open,
  ) => {
    const [first] = JSON.parse(firstFile).results;
    const newer = { id: 'b1', version: 2, solved: 'twice' };
    const broken = { id: 'b2', version: 1 };
    await open('here').add([first, newer, broken] as Result[]);
    const drawer = new Drawer();
    const here = start(open('here'), drawer);
    equal(await here.results(), [first]);
    await here.save();
    const saved = JSON.parse(drawer.file ?? '').results;
    equal(saved.toSorted(byId), [first, newer]);
  },

  'what this version cannot read in a game is passed over, but stays and is saved': async (
    open,
  ) => {
    const { entries, ...file } = JSON.parse(firstFileWithGames);
    const [beginning, move] = entries;
    // The one that it comes after is there, although only a newer version can read that one.
    const unknown = { ...move, id: 'h1', after: 'h3', kind: 'offer', of: 'draw' };
    const newer = [
      { version: 3, id: 'h2' },
      { ...move, id: 'h3', version: 3, move: ['f2f3', 'e7e5'] },
      // Without its beginning, a game does not count, although this version can read its move.
      { ...beginning, game: 'g3', id: 'h5', version: 3 },
      { ...move, game: 'g3', id: 'h6', after: 'h5' },
    ];
    const drawer = new Drawer(
      JSON.stringify({ ...file, entries: [...newer, unknown, ...entries] }),
    );
    const here = start(open('here'), drawer);
    // Nobody can say how much there is in what only a newer version can read.
    equal(await here.readIn(), { results: 1, games: 2 });
    await open('here').games.add([{ ...move, id: 'h4', move: 'somewhere' }]);
    const ids = (await here.games.entriesOf('g1')).map(({ id }) => id);
    equal(ids, ['e1', 'e2', 'h1', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9']);
    await here.save();
    const saved = JSON.parse(drawer.file ?? '').entries;
    equal(saved.toSorted(byId), [...entries, unknown, ...newer].toSorted(byId));
  },
};

async function cannotBeReadIn(open: Open, files: Iterable<string>, failed: Flaw): Promise<void> {
  const drawer = new Drawer();
  const here = start(open('here'), drawer);
  await here.record(attempt('one'), 1);
  await here.games.record('one', played('g1'), 1);
  await here.save();
  const saved = drawer.file;
  for (const file of files) {
    drawer.file = file;
    equal([file, await here.readIn()], [file, { failed }]);
    await here.save();
    equal(drawer.file, saved);
  }
}

/**
 * A file as the first version saves it, with every kind of result and every area. It is never to
 * be changed: whoever has such a file wants to read it in, however old it is.
 */
export const firstFile = `{"app":"freibauer","version":1,"results":[
{"version":1,"id":"a1","device":"d1","time":1798282800000,"kind":"free","puzzle":{"id":"00sHx","rating":1760,"deviation":80,"area":"tactics"},"solved":true,"duration":8123},
{"version":1,"id":"a2","device":"d1","time":1798282860000,"kind":"test","round":"r1","puzzle":{"id":"01tg7","rating":1002,"deviation":75,"area":"endgame"},"solved":false,"duration":2310},
{"version":1,"id":"a3","device":"d1","time":1798282920000,"kind":"mixed","round":"r2","puzzle":{"id":"strategy-17","rating":1500,"deviation":150,"area":"strategy"},"solved":true,"duration":41000},
{"version":1,"id":"a4","device":"d2","time":1798282980000,"kind":"exercise","round":"r3","exercise":"fork","puzzle":{"id":"02Bnm","rating":1410.5,"deviation":77,"area":"calculation"},"solved":true,"duration":15250},
{"version":1,"id":"a5","device":"d2","time":1798283040000,"kind":"free","puzzle":{"id":"03xPd","rating":1290,"deviation":82,"area":"opening"},"solved":true,"duration":6400}
]}`;

/**
 * The same for the first version that keeps games: one that was played to the end, with a move taken
 * back in between, and one that was abandoned. This is never to be changed either.
 */
export const firstFileWithGames = `{"app":"freibauer","version":2,"results":[
{"version":1,"id":"b1","device":"d1","time":1798443000000,"kind":"free","puzzle":{"id":"00sHx","rating":1760,"deviation":80,"area":"tactics"},"solved":false,"duration":8123,"wrongMove":{"ply":0,"move":"e2e4"}}
],"entries":[
{"version":1,"id":"e1","game":"g1","device":"d1","time":1798443600000,"kind":"beginning","player":"white","opponent":{"number":3,"version":0},"engine":"19.0.2","start":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","lot":"01010101","halts":false,"strength":1500},
{"version":1,"id":"e2","game":"g1","device":"d1","time":1798443604000,"after":"e1","kind":"move","move":"f2f3","duration":4000},
{"version":1,"id":"e3","game":"g1","device":"d1","time":1798443604600,"after":"e2","kind":"move","move":"e7e5","duration":600},
{"version":1,"id":"e4","game":"g1","device":"d1","time":1798443606700,"after":"e3","kind":"move","move":"a2a4","duration":2100},
{"version":1,"id":"e5","game":"g1","device":"d1","time":1798443607300,"after":"e4","kind":"move","move":"d7d5","duration":600},
{"version":1,"id":"e6","game":"g1","device":"d1","time":1798443609000,"after":"e5","kind":"takenBack","ply":2},
{"version":1,"id":"e7","game":"g1","device":"d1","time":1798443614200,"after":"e6","kind":"move","move":"g2g4","duration":5200},
{"version":1,"id":"e8","game":"g1","device":"d1","time":1798443614800,"after":"e7","kind":"move","move":"d8h4","duration":600},
{"version":1,"id":"e9","game":"g1","device":"d1","time":1798443614801,"after":"e8","kind":"end","by":"checkmate","winner":"black"},
{"version":1,"id":"f1","game":"g2","device":"d2","time":1798444800000,"kind":"beginning","player":"black","opponent":{"number":1,"version":0},"engine":"19.0.2","start":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","lot":"02020202","halts":false,"strength":1210},
{"version":1,"id":"f2","game":"g2","device":"d2","time":1798444800600,"after":"f1","kind":"move","move":"e2e4","duration":600},
{"version":1,"id":"f3","game":"g2","device":"d2","time":1798444890000,"after":"f2","kind":"end","by":"abandoned"}
]}`;

/**
 * What the first version that stops after blunders adds to a game: how good a move was, why the game
 * has stopped, and what the player has asked for. This is never to be changed either.
 */
export const firstHalt = `[
{"version":1,"id":"k1","game":"g1","device":"d1","time":1798443616000,"after":"e9","kind":"evaluation","nodes":100000,"found":[{"position":"7k/8/5K2/8/8/8/8/6Q1 w - - 1 2","mate":1,"moves":"g1g7"},{"position":"r1bqkbnr/pppp1ppp/2n5/4p1N1/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 3 3","cp":420,"moves":"d8g5 d2d4 g5g6"}]},
{"version":1,"id":"k2","game":"g1","device":"d1","time":1798443617000,"after":"k1","kind":"halt","move":"f3g5","cost":"material","lost":{"kind":"newSquare","says":"newSquare","pieces":["knight"],"about":38},"missed":{"kind":"mate","says":"mateAtOnce","pieces":[],"marks":[{"kind":"circle","square":42}]}},
{"version":1,"id":"k3","game":"g1","device":"d1","time":1798443618000,"after":"k2","kind":"hint"},
{"version":1,"id":"k4","game":"g1","device":"d1","time":1798443619000,"after":"k3","kind":"solution"}
]`;

/**
 * What the first version in which blunders come again adds to a game: the player has first missed one
 * and then solved it. This is never to be changed either.
 */
export const firstAttempts = `[
{"version":1,"id":"m1","game":"g1","device":"d1","time":1798702900000,"after":"k4","kind":"attempt","position":"rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2","round":"r4","solved":false,"duration":9000,"wrongMove":"b1a3"},
{"version":1,"id":"m2","game":"g1","device":"d1","time":1798962200000,"after":"m1","kind":"attempt","position":"rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2","round":"r5","solved":true,"duration":5200}
]`;

/**
 * What the first version that reads in games from other places keeps of one. Versions before that one
 * know neither its first entry nor a beginning without an opponent, so they pass over the whole game.
 * This is never to be changed either.
 */
export const firstReadIn = `[
{"version":2,"id":"n1","game":"r1","device":"d1","time":0,"kind":"elsewhere"},
{"version":1,"id":"n2","game":"r1","device":"d1","time":1,"after":"n1","kind":"move","move":"f2f3","duration":0},
{"version":1,"id":"n3","game":"r1","device":"d1","time":2,"after":"n2","kind":"move","move":"e7e5","duration":0},
{"version":1,"id":"n4","game":"r1","device":"d1","time":3,"after":"n3","kind":"end","by":"elsewhere","winner":"black"},
{"version":2,"id":"n5","game":"r1","device":"d1","time":1798962300000,"after":"n4","kind":"beginning","player":"white","source":{"white":"InventedRook","black":"MadeUpPawn","date":"2026-11-12T18:03:11Z","site":"https://lichess.org/madeup01"},"start":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","strength":1480}
]`;

function* newerFiles(): Generator<string> {
  const newer = { version: 2, id: 'a6' };
  for (const file of [firstFile, firstFileWithGames].map((file) => JSON.parse(file))) {
    yield JSON.stringify({ ...file, version: 3 });
    yield JSON.stringify({ ...file, results: [...file.results, newer] });
  }
  yield JSON.stringify({ app: 'freibauer', version: 3, progress: 'in another form' });
}

function* brokenFiles(): Generator<string> {
  yield '';
  yield 'Freibauer';
  yield firstFile.slice(0, -10);
  // More than a number can hold
  yield firstFile.replace('"duration":8123', '"duration":1e999');
  for (const other of [null, 42, 'freibauer', [], {}]) yield JSON.stringify(other);

  const file = JSON.parse(firstFile);
  yield JSON.stringify({ ...file, app: 'another' });
  for (const version of [undefined, null, '1', 0, 1.5]) yield JSON.stringify({ ...file, version });
  for (const results of [undefined, null, {}, 'a1']) yield JSON.stringify({ ...file, results });

  // One damaged result is enough, although the others are fine.
  const good = file.results.at(-1);
  const without = (from: object) =>
    Object.keys(from).flatMap((field) => [undefined, null].map((no) => ({ ...from, [field]: no })));
  const damaged = [
    null,
    [],
    'a4',
    ...file.results.flatMap(without),
    ...without(good.puzzle).map((puzzle) => ({ ...good, puzzle })),
    { ...good, id: '' },
    { ...good, id: 4 },
    { ...good, time: '2026-12-26' },
    // No date is that late, and the other one is on a day that not every time zone has.
    { ...good, time: 9e15 },
    { ...good, time: -8.64e15 },
    { ...good, kind: 'other' },
    ...['1300', null].map((selfAssessment) => ({ ...file.results[1], selfAssessment })),
    { ...good, puzzle: { ...good.puzzle, rating: '1410' } },
    { ...good, puzzle: { ...good.puzzle, area: 'other' } },
    { ...good, solved: 'yes' },
    { ...good, duration: -1 },
  ];
  for (const result of damaged) {
    yield JSON.stringify({ ...file, results: [...file.results, result] });
  }

  // So is one damaged entry of a game.
  const both = JSON.parse(firstFileWithGames);
  yield firstFileWithGames.slice(0, -10);
  for (const no of [undefined, null, {}, 'e1']) {
    yield JSON.stringify({ ...both, results: no });
    yield JSON.stringify({ ...both, entries: no });
  }
  const entry = (id: string) => both.entries.find((entry: KeptEntry) => entry.id === id);
  const [beginning, move, takenBack, end] = ['e1', 'e2', 'e6', 'e9'].map(entry);
  const { winner, ...draw } = end;
  const [evaluation, { lost, missed, ...halt }] = JSON.parse(firstHalt);
  const [withMate, withPawns] = evaluation.found;
  const [, solved] = JSON.parse(firstAttempts);
  const [first, , , , readIn] = JSON.parse(firstReadIn);
  const from = (source: object) => ({ ...readIn, source: { ...readIn.source, ...source } });
  const damagedEntries = [
    null,
    [],
    'e1',
    ...[beginning, move, takenBack, draw, evaluation, halt, solved].flatMap(without),
    ...without(beginning.opponent).map((opponent) => ({ ...beginning, opponent })),
    ...[0, 1.5].map((number) => ({ ...beginning, opponent: { ...beginning.opponent, number } })),
    { ...beginning, player: 'both' },
    // The second one has no kings.
    ...['somewhere', '8/8/8/8/8/8/8/8 w - - 0 1'].map((start) => ({ ...beginning, start })),
    { ...beginning, strength: '1500' },
    // The second one would put a new piece on the board, which chess does not know.
    ...['f2f9', 'P@f3', 'Nf3'].map((uci) => ({ ...move, move: uci })),
    { ...move, duration: -1 },
    { ...move, id: '' },
    { ...move, game: 7 },
    { ...move, time: 9e15 },
    ...[-1, 1.5].map((ply) => ({ ...takenBack, ply })),
    { ...move, after: 1 },
    // Every kind has to say what it comes after, also one that only another version knows.
    { ...move, kind: 'offer', after: undefined },
    ...[null, 'nobody'].map((winner) => ({ ...end, winner })),
    // One damaged position is enough, too.
    ...[...without(withMate), ...without(withPawns), null, 'k1'].map((one) => ({
      ...evaluation,
      found: [...evaluation.found, one],
    })),
    { ...evaluation, nodes: 0.5 },
    { ...evaluation, found: [{ ...withPawns, moves: 'd8g5 somewhere' }] },
    { ...halt, move: 'Ng5' },
    { ...halt, lost: 'newSquare' },
    { ...halt, missed: true },
    { ...solved, position: 'somewhere' },
    { ...solved, round: '' },
    { ...solved, solved: 'yes' },
    { ...solved, duration: -1 },
    ...[null, 'Na3'].map((wrongMove) => ({ ...solved, wrongMove })),
    ...[first, readIn].flatMap(without),
    { ...readIn, player: 'both' },
    { ...readIn, start: 'somewhere' },
    { ...readIn, strength: '1500' },
    // The first version knows neither of these.
    ...[first, readIn].map((entry) => ({ ...entry, version: 1 })),
    { ...beginning, version: 2 },
    ...['white', 'black', 'date', 'site'].flatMap((field) =>
      [null, '', 7].map((no) => from({ [field]: no })),
    ),
    // The second one is in no calendar.
    ...['2026.11.12', '2026-02-30', '2026-11-12T18:03'].map((date) => from({ date })),
    // Not even a newer version could do anything with it.
    { ...move, version: 3, id: undefined },
  ];
  for (const entry of damagedEntries) {
    yield JSON.stringify({ ...both, entries: [...both.entries, entry] });
  }
}

/** Stands in for the dialogs. The player puts a file into it and later picks the same one. */
class Drawer implements Dialogs {
  constructor(public file?: string) {}

  async save(_name: string, content: AsyncIterable<string>): Promise<void> {
    this.file = await text(content);
  }

  async choose(): Promise<Blob | undefined> {
    return this.file === undefined ? undefined : new Blob([this.file]);
  }
}

/** All pieces of a file. */
export async function text(pieces: AsyncIterable<string>): Promise<string> {
  let all = '';
  for await (const piece of pieces) all += piece;
  return all;
}

/** For comparing what came in any order. */
export const byId = (a: Kept, b: Kept): number => (a.id < b.id ? -1 : 1);

/** Every entry that is kept. */
export async function everything(games: Pick<GameStorage, 'all'>): Promise<Kept[]> {
  const all: Kept[] = [];
  for await (const some of games.all()) all.push(...some);
  return all;
}

/** As many copies of these games. */
export const copiesOf = (entries: readonly KeptEntry[], count: number): KeptEntry[] =>
  Array.from({ length: count }, (_, i) =>
    entries.map((entry) => ({
      ...entry,
      id: `${entry.id} of ${i}`,
      game: `${entry.game} of ${i}`,
      ...('after' in entry && { after: `${entry.after} of ${i}`.slice(0, 8) }),
    })),
  ).flat();

/** The first game of the example, the way it is kept. */
const wholeGame: readonly KeptEntry[] = JSON.parse(firstFileWithGames).entries.filter(
  ({ game }: KeptEntry) => game === 'g1',
);

/**
 * The same game in a file that comes in one entry at a time. A browser hands them out in the order
 * of their ids, and those come by chance.
 */
const oneByOne = (game: readonly KeptEntry[]): KeptEntry[][] =>
  [6, 3, 1, 9, 7, 4, 2, 0, 10, 5, 8].filter((i) => i < game.length).map((i) => [game[i]!]);
const newerFile = oneByOne(wholeGame);

/** Somebody reads in this file, but there is only so much room, and the app does not get to its end. */
async function breakOff(file: KeptEntry[][], room: number, storage: ProgressStorage) {
  const added = await start(withRoomFor(room, storage))
    .games.add(file)
    .catch(() => 'broken off');
  equal(added, 'broken off');
}

/** The same storage, but somebody can add games only so many times. Then it is full. */
function withRoomFor(times: number, storage: ProgressStorage): ProgressStorage {
  const { games } = storage;
  const add = games.add.bind(games);
  games.add = async (entries) => {
    if (times-- > 0) return add(entries);
    // One of the games may still get in. The last one, because its end may only come next time.
    const last = [...Map.groupBy(entries, ({ game }) => game).values()].at(-1);
    await add(last ?? []);
    throw new Error('The storage is full');
  };
  return storage;
}

/** Starts the app on a device. */
const start = (storage: ProgressStorage, drawer = new Drawer()) => new Progress(storage, drawer);

const attempt = (puzzle: string, solved = true): NewResult => ({
  kind: 'free',
  puzzle: { id: puzzle, rating: 1500, deviation: 80, area: 'tactics' },
  solved,
  duration: 4000,
});

/** What has happened in a game of the example above, step by step. */
export const played = (game: string): Entry[] =>
  JSON.parse(firstFileWithGames)
    .entries.filter((entry: KeptEntry) => entry.game === game)
    .map(told);

/** What there is to keep of the game that was played elsewhere. */
const elsewhere: readonly Entry[] = JSON.parse(firstReadIn).map(told);

/** The same for somebody who says that they were this side, and who is that strong. */
const readInAs = (player: Color, strength: number): Entry[] =>
  elsewhere.map((entry) => (entry.kind === 'beginning' ? { ...entry, player, strength } : entry));

/** Which side the player was in that game, how strong, and since when. The list says so as well. */
async function sideIn({ games }: Progress) {
  const [listed, ...more] = (await games.list()).games;
  equal(more, []);
  const game = await keptGame(games, 'r1');
  equal(told(game!.beginning), told(listed!.beginning));
  const { player, strength } = listed!.beginning;
  return [player, strength, listed!.time];
}

/** What an entry tells about the game, without all that is only there to keep it. */
function told({
  version,
  id,
  game,
  device,
  time,
  after,
  ...entry
}: Entry & Partial<Envelope & { after: string }>): Entry {
  return entry as Entry;
}

/**
 * Games that stop after a blunder. In the first one, the player plays something else after a hint,
 * in the second one after the solution, and in the third one they stay with their move.
 */
export const gamesWithHalts: readonly KeptEntry[] = (() => {
  const [beginning, f3, e5, a4, d5, takenBack, g4, h4, end] = played('g1') as [Entry, ...Entry[]];
  const [evaluation, halt, hint, solution] = JSON.parse(firstHalt).map(told);
  const stops = [beginning, f3, e5, a4, evaluation, { ...halt, move: 'a2a4' }];
  const games = {
    h1: [...stops, hint, takenBack, g4, h4, end],
    h2: [...stops, solution, takenBack, g4, h4, end],
    h3: [...stops, hint, d5, g4, h4, end],
  };
  return Object.entries(games).flatMap(([game, entries]) =>
    entries.map((entry, i) => ({
      ...entry,
      version: 1,
      id: `${game} ${i}`,
      game,
      device: 'd1',
      time: 1798450000000 + 1000 * i,
      ...(i > 0 && { after: `${game} ${i - 1}` }),
    })),
  );
})();

const gamesOf = (entries: readonly KeptEntry[]) => [
  ...Map.groupBy(entries, ({ game }) => game).values(),
];

/** Which entry each one of a game comes after, by its place among them. The first one has none. */
const predecessors = (entries: readonly RecordedEntry[]): (number | undefined)[] =>
  entries.map(({ after }) =>
    after === undefined ? undefined : entries.findIndex(({ id }) => id.slice(0, 8) === after),
  );

const names = (results: Result[]) => results.map(({ puzzle }) => puzzle.id);

function equal(actual: unknown, expected: unknown): void {
  const [is, should] = [actual, expected].map(sorted);
  if (is !== should) throw new Error(`This is\n${is}\nbut it should be\n${should}`);
}

/** The same text for the same content, in whatever order the fields come. */
function sorted(value: unknown): string {
  return JSON.stringify(
    value,
    (_, part) =>
      part && typeof part === 'object' && !Array.isArray(part)
        ? Object.fromEntries(Object.entries(part).sort())
        : part,
    1,
  );
}

/** Runs all checks where the page is, and says of each that it has `passed` or what is wrong. */
export async function outcomesOf(open: Open): Promise<Record<string, string>> {
  const outcomes: Record<string, string> = {};
  for (const [name, check] of Object.entries(checks)) {
    // No check finds what another one has left.
    outcomes[name] = await check((device) => open(`${name}, ${device}`)).then(
      () => 'passed',
      (error) => String(error),
    );
  }
  return outcomes;
}
