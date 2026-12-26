import type { Files } from './files';
import { Progress } from './progress';
import type { Outcome, Result } from './result';
import { countSolved } from './solved';
import type { ProgressStorage } from './storage';

/** Opens the storage on a device, empty at first. The same name leads to the same place again. */
type Open = (device: string) => ProgressStorage;

/**
 * What every storage has to do, whichever form of the app it belongs to. The checks throw where it
 * does not. They need nothing else, so they run wherever the storage does: in Node, in a browser
 * and in the window of the Mac app.
 */
export const checks: Record<string, (open: Open) => Promise<void>> = {
  'what was recorded is still there after a restart': async (open) => {
    const before = new Progress(open('here'), new Drawer());
    await before.record(solved('one'), 1);
    await before.record(failed('two'), 2);
    const results = await before.results();
    equal(
      results.map(({ puzzle, solved }) => [puzzle.id, solved]),
      [
        ['one', true],
        ['two', false],
      ],
    );
    equal(await new Progress(open('here'), new Drawer()).results(), results);
  },

  'two windows keep what is recorded in both of them at once': async (open) => {
    const [one, other] = [
      new Progress(open('here'), new Drawer()),
      new Progress(open('here'), new Drawer()),
    ];
    const names = ['a', 'b', 'c', 'd', 'e', 'f'];
    await Promise.all(names.map((name, i) => (i % 2 ? one : other).record(solved(name), i)));
    equal(
      (await one.results()).map(({ puzzle }) => puzzle.id),
      names,
    );
    equal(await other.results(), await one.results());
  },

  'every place has an id of its own that stays the same': async (open) => {
    const here = await Promise.all([open('here').device(), open('here').device()]);
    const there = await open('there').device();
    equal(here, [here[0], here[0]]);
    equal(await open('here').device(), here[0]);
    equal(here[0] !== there && here[0].length > 0, true);
  },

  'what was saved can be read in somewhere else': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [new Progress(open('here'), drawer), new Progress(open('there'), drawer)];
    await here.record(solved('one'), 1);
    await here.record(failed('two'), 2);
    await here.save();
    equal(await there.readIn(), { added: 2 });
    equal(await there.results(), await here.results());
  },

  'reading the same file in twice changes nothing': async (open) => {
    const drawer = new Drawer();
    const [here, there] = [new Progress(open('here'), drawer), new Progress(open('there'), drawer)];
    await here.record(solved('one'), 1);
    await here.save();
    await there.readIn();
    const results = await there.results();
    equal(await there.readIn(), { added: 0 });
    equal(await there.results(), results);
    equal(await here.readIn(), { added: 0 });
  },

  'without a file nothing happens': async (open) => {
    const here = new Progress(open('here'), new Drawer());
    equal([await here.readIn()], [undefined]);
    equal(await here.results(), []);
  },

  'two devices get to the same numbers, in both directions': async (open) => {
    const [ours, theirs] = [new Drawer(), new Drawer()];
    const here = new Progress(open('here'), ours);
    const there = new Progress(open('there'), theirs);
    await here.record(solved('on both'), 1);
    await here.save();
    theirs.file = ours.file;
    await there.readIn();

    await here.record(solved('here'), 2);
    await there.record(solved('there'), 2);
    await there.record(failed('there'), 3);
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
    const here = new Progress(open('here'), new Drawer(firstFile));
    await here.readIn();
    const again = new Drawer(JSON.stringify({ ...file, results: [changed, ...others] }));
    equal(await new Progress(open('here'), again).readIn(), { added: 0 });
    equal(await here.results(), file.results);
  },

  'adding leaves what is already there as it is': async (open) => {
    const [first, second] = JSON.parse(firstFile).results;
    await open('here').add([first]);
    await open('here').add([{ ...first, solved: !first.solved }, second]);
    const results = await new Progress(open('here'), new Drawer()).results();
    equal(results, [first, second]);
  },

  'a result that is in a file twice counts once': async (open) => {
    const file = JSON.parse(firstFile);
    const twice = JSON.stringify({ ...file, results: [...file.results, ...file.results] });
    const here = new Progress(open('here'), new Drawer(twice));
    equal(await here.readIn(), { added: 4 });
    equal(await here.results(), file.results);
  },

  'two windows can read the same file in at once': async (open) => {
    const drawer = new Drawer(firstFile);
    const [one, other] = [new Progress(open('here'), drawer), new Progress(open('here'), drawer)];
    await one.record(solved('one'), 1);
    await Promise.all([one.readIn(), other.readIn(), one.record(solved('two'), 2)]);
    equal((await one.results()).length, 6);
    equal(await other.results(), await one.results());
  },

  'a broken file changes nothing': async (open) => {
    const drawer = new Drawer();
    const here = new Progress(open('here'), drawer);
    await here.record(solved('one'), 1);
    const results = await here.results();
    for (const file of brokenFiles()) {
      drawer.file = file;
      equal([file, await here.readIn()], [file, { failed: 'broken' }]);
      equal(await here.results(), results);
    }
  },

  'a file from a newer version changes nothing': async (open) => {
    const drawer = new Drawer();
    const here = new Progress(open('here'), drawer);
    await here.record(solved('one'), 1);
    const results = await here.results();
    for (const file of newerFiles()) {
      drawer.file = file;
      equal([file, await here.readIn()], [file, { failed: 'newer' }]);
      equal(await here.results(), results);
    }
  },

  'a file from the first version can still be read in': async (open) => {
    const here = new Progress(open('here'), new Drawer(firstFile));
    equal(await here.readIn(), { added: 4 });
    equal(await here.results(), JSON.parse(firstFile).results);
  },

  'what a newer version has added to a result is kept': async (open) => {
    const file = JSON.parse(firstFile);
    file.results[0].hints = 2;
    file.results[0].puzzle.themes = ['fork'];
    const drawer = new Drawer(JSON.stringify(file));
    const [here, there] = [new Progress(open('here'), drawer), new Progress(open('there'), drawer)];
    equal(await here.readIn(), { added: 4 });
    drawer.file = undefined;
    await here.save();
    equal(await there.readIn(), { added: 4 });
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
    const here = new Progress(open('here'), drawer);
    equal(await here.results(), [first]);
    await here.save();
    equal(JSON.parse(drawer.file ?? '').results, [first, newer]);
  },
};

/**
 * A file as the first version saves it, with one result of each kind. It is never to be changed:
 * whoever has such a file wants to read it in, however old it is.
 */
const firstFile = `{
"app": "freibauer",
"version": 1,
"results": [
{"version":1,"id":"a1","device":"d1","time":1798282800000,"kind":"free","puzzle":{"id":"00sHx","rating":1760,"deviation":80,"area":"tactics"},"solved":true,"duration":8123},
{"version":1,"id":"a2","device":"d1","time":1798282860000,"kind":"test","round":"r1","puzzle":{"id":"01tg7","rating":1002,"deviation":75,"area":"endgame"},"solved":false,"duration":2310},
{"version":1,"id":"a3","device":"d1","time":1798282920000,"kind":"mixed","round":"r2","puzzle":{"id":"strategy-17","rating":1500,"deviation":150,"area":"strategy"},"solved":true,"duration":41000},
{"version":1,"id":"a4","device":"d2","time":1798282980000,"kind":"exercise","round":"r3","exercise":"fork","puzzle":{"id":"02Bnm","rating":1410,"deviation":77,"area":"calculation"},"solved":true,"duration":15250.5}
]
}
`;

function* newerFiles(): Generator<string> {
  const file = JSON.parse(firstFile);
  yield JSON.stringify({ ...file, version: 2 });
  yield JSON.stringify({ app: 'freibauer', version: 2, progress: 'in another form' });
  yield JSON.stringify({ ...file, results: [...file.results, { version: 2, id: 'a5' }] });
}

function* brokenFiles(): Generator<string> {
  yield '';
  yield 'Freibauer';
  yield firstFile.slice(0, -10);
  for (const other of [null, 42, 'freibauer', [], {}]) yield JSON.stringify(other);

  const file = JSON.parse(firstFile);
  yield JSON.stringify({ ...file, app: 'another' });
  for (const version of [undefined, null, '1', 0, 1.5]) yield JSON.stringify({ ...file, version });
  for (const results of [undefined, null, {}, 'a1']) yield JSON.stringify({ ...file, results });

  // One damaged result is enough, although the others are fine.
  const good = file.results.at(-1);
  const damaged = [
    null,
    [],
    'a4',
    ...file.results.flatMap((result: object) =>
      Object.keys(result).map((field) => ({ ...result, [field]: undefined })),
    ),
    ...Object.keys(good).map((field) => ({ ...good, [field]: null })),
    ...Object.keys(good.puzzle).map((field) => ({
      ...good,
      puzzle: { ...good.puzzle, [field]: undefined },
    })),
    { ...good, id: '' },
    { ...good, id: 4 },
    { ...good, time: '2026-12-26' },
    { ...good, duration: -1 },
    { ...good, solved: 'yes' },
    { ...good, kind: 'other' },
    { ...good, puzzle: { ...good.puzzle, area: 'other' } },
    { ...good, puzzle: { ...good.puzzle, rating: '1410' } },
  ];
  for (const result of damaged) {
    yield JSON.stringify({ ...file, results: [...file.results, result] });
  }
}

/** Stands in for the dialogs. The player puts a file into it and later picks the same one. */
class Drawer implements Files {
  constructor(public file?: string) {}

  async save(_name: string, content: string): Promise<void> {
    this.file = content;
  }

  async choose(): Promise<string | undefined> {
    return this.file;
  }
}

const attempt = (id: string, solved: boolean): Outcome => ({
  kind: 'free',
  puzzle: { id, rating: 1500, deviation: 80, area: 'tactics' },
  solved,
  duration: 4000,
});
const solved = (id: string) => attempt(id, true);
const failed = (id: string) => attempt(id, false);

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
