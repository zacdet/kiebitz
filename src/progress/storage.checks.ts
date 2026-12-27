import type { Dialogs } from './dialogs';
import { Progress } from './progress';
import type { Flaw, NewResult, Result } from './result';
import { countSolved } from './solved';
import type { ProgressStorage } from './storage';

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

  'whoever asks while a result is being recorded gets it as well': async (open) => {
    const drawer = new Drawer();
    const here = start(open('here'), drawer);
    const recorded = here.record(attempt('one'), 1);
    equal(names(await here.results()), ['one']);
    await recorded;

    void here.record(attempt('two'), 2);
    await here.save();
    equal(names(JSON.parse(drawer.file ?? '').results).sort(), ['one', 'two']);
  },

  'two windows keep what is recorded in both of them at once': async (open) => {
    const windows = [start(open('here')), start(open('here'))] as const;
    const puzzles = ['a', 'b', 'c', 'd', 'e', 'f'];
    await Promise.all(puzzles.map((name, i) => windows[i % 2 ? 0 : 1].record(attempt(name), i)));
    for (const window of windows) equal(names(await window.results()), puzzles);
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
    equal(await there.readIn(), { added: 2 });
    equal(await there.results(), await here.results());
  },

  'reading the same file in twice changes nothing': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [start(open('here'), drawer), start(open('there'), drawer)];
    await here.record(attempt('one'), 1);
    await here.save();
    equal(await there.readIn(), { added: 1 });
    const results = await there.results();
    equal(await there.readIn(), { added: 0 });
    equal(await there.results(), results);
    equal(await here.readIn(), { added: 0 });
    equal(await here.results(), results);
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
    equal(await here.readIn(), { added: 2 });
    equal(await there.readIn(), { added: 1 });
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
    equal(await here.readIn(), { added: 0 });
    equal(await here.results(), file.results);
  },

  'adding leaves what is already there as it is': async (open) => {
    const [first, second] = JSON.parse(firstFile).results;
    await open('here').add([first]);
    await open('here').add([{ ...first, solved: !first.solved }, second]);
    equal(await start(open('here')).results(), [first, second]);
  },

  'a result that is in a file twice counts once': async (open) => {
    const file = JSON.parse(firstFile);
    const twice = { ...file, results: [...file.results, ...file.results] };
    const here = start(open('here'), new Drawer(JSON.stringify(twice)));
    equal(await here.readIn(), { added: file.results.length });
    equal(await here.results(), file.results);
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
    equal(await here.readIn(), { added: results.length });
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
};

async function cannotBeReadIn(open: Open, files: Iterable<string>, failed: Flaw): Promise<void> {
  const drawer = new Drawer();
  const here = start(open('here'), drawer);
  await here.record(attempt('one'), 1);
  const results = await here.results();
  for (const file of files) {
    drawer.file = file;
    equal([file, await here.readIn()], [file, { failed }]);
    equal(await here.results(), results);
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

function* newerFiles(): Generator<string> {
  const file = JSON.parse(firstFile);
  yield JSON.stringify({ ...file, version: 2 });
  yield JSON.stringify({ app: 'freibauer', version: 2, progress: 'in another form' });
  yield JSON.stringify({ ...file, results: [...file.results, { version: 2, id: 'a6' }] });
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
}

/** Stands in for the dialogs. The player puts a file into it and later picks the same one. */
class Drawer implements Dialogs {
  constructor(public file?: string) {}

  async save(_name: string, content: string): Promise<void> {
    this.file = content;
  }

  async choose(): Promise<string | undefined> {
    return this.file;
  }
}

/** Starts the app on a device. */
const start = (storage: ProgressStorage, drawer = new Drawer()) => new Progress(storage, drawer);

const attempt = (puzzle: string, solved = true): NewResult => ({
  kind: 'free',
  puzzle: { id: puzzle, rating: 1500, deviation: 80, area: 'tactics' },
  solved,
  duration: 4000,
});

const byId = (a: Result, b: Result) => (a.id < b.id ? -1 : 1);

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
