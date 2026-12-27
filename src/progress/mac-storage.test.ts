import { expect, test } from 'vitest';
import { shellBehind, type Request } from './mac-shell';
import { MacStorage } from './mac-storage';
import { Progress } from './progress';
import type { NewResult } from './result';
import type { Entry } from './storage';
import { checks, firstFile } from './storage.checks';

// In the window of the Mac app, `pnpm mac:check` runs them.
for (const [name, check] of Object.entries(checks)) {
  test(`the storage for the Mac app: ${name}`, () => {
    const mac = new Mac();
    return check((device) => mac.storage(device));
  });
}

test('there is something to check', () => {
  expect(Object.keys(checks)).not.toEqual([]);
});

test('a crash while something is written harms nothing else, wherever it happens', async () => {
  const [first, second, third, next] = JSON.parse(firstFile).results;
  const mac = new Mac();
  await mac.storage().device();
  await mac.storage().add([first]);
  await mac.storage().add([second, third]);
  const file = mac.files.get('progress.jsonl')!;
  for (let end = 0; end < file.length; end++) {
    mac.files.set('progress.jsonl', file.slice(0, end));
    const kept = await mac.storage().read();
    // What was added together is there together, or not at all.
    expect([[], [first], [first, second, third]]).toContainEqual(kept);

    const device = await mac.storage().device();
    await mac.storage().add([next]);
    expect(await mac.storage().device()).toBe(device);
    expect(await mac.storage().read()).toEqual([...kept, next]);
  }
});

test('if one result cannot be written, the later ones wait with it', async () => {
  const mac = new Mac();
  const progress = new Progress(mac.storage(), mac.dialogs);
  const times = async () => (await progress.results()).map(({ time }) => time);
  await progress.record(solved, 1);
  mac.room = 100;
  await progress.record(solved, 2);
  await progress.record(solved, 3);
  expect(progress.notKept).toBe(true);
  expect(await times()).toEqual([1]);
  mac.room = Infinity;
  await progress.record(solved, 4);
  expect(progress.notKept).toBe(false);
  expect(await times()).toEqual([1, 2, 3, 4]);
});

test('the file that the first version has left can still be read', async () => {
  const { results } = JSON.parse(firstFile);
  // Like the file for reading in, this is never to be changed.
  const entries = [{ device: 'd1' }, results.slice(0, 1), results.slice(1)];
  const mac = new Mac();
  mac.files.set('progress.jsonl', entries.map((entry) => `\n${JSON.stringify(entry)}\n`).join(''));
  expect(await mac.storage().device()).toBe('d1');
  expect(await mac.storage().read()).toEqual(results);
});

test('entries of a newer version stay in the file and do not get in the way', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  await mac.storage().add([first]);
  const newer = '\n{"goal":2000}\n\n[42,null,{"id":7}]\n';
  mac.files.set('progress.jsonl', mac.files.get('progress.jsonl') + newer);
  await mac.storage().device();
  await mac.storage().add([second]);
  expect(await mac.storage().read()).toEqual([first, second]);
  expect(mac.files.get('progress.jsonl')).toContain(newer);
});

test('an id that another window makes up a little later does not count', async () => {
  const mac = new Mac();
  const storage = mac.storage();
  const device = await storage.device();
  const later = '\n{"device":"later"}\n';
  mac.files.set('progress.jsonl', mac.files.get('progress.jsonl') + later);
  expect(await storage.device()).toBe(device);
  expect(await mac.storage().device()).toBe(device);
});

test('whoever reads everything meanwhile does not bring in a second id', async () => {
  const mac = new Mac();
  const storage = mac.storage();
  await storage.device();
  const file = mac.files.get('progress.jsonl');
  mac.isSlow = true;
  await Promise.all([storage.device(), storage.read()]);
  expect(mac.files.get('progress.jsonl')).toBe(file);
});

test('letters and signs of every kind stay what they are', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const storage = new Mac().storage();
  const written = { ...first, note: 'Dvořák über „♞f3“\n\u2028\u007f😀\ud800' };
  await storage.add([written]);
  expect(await storage.read()).toEqual([written]);
  await storage.add([second]);
  expect(await storage.read()).toEqual([written, second]);
});

test('what was read once is not read again, but for its end', async () => {
  const [first, second, third] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  await storage.add([second]);
  await storage.read();
  await storage.add([third]);
  mac.handedOut = '';
  expect(await storage.read(ids(first, second))).toEqual([third]);
  expect(mac.handedOut).toContain(third.id);
  expect(mac.handedOut).not.toContain(first.id);
});

test('whoever knows nothing gets what is in the file now, whatever has happened to it', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  await storage.read();
  // It is just as long and ends the same way.
  const changed = mac.files.get('progress.jsonl')!.replace(first.id, second.id);
  mac.files.set('progress.jsonl', changed);
  expect(await storage.read()).toEqual([{ ...first, id: second.id }]);
});

for (const [size, count] of [
  ['shorter', 2],
  ['longer', 1],
] as const) {
  test(`if a ${size} file replaces the one of the open app, all of it counts`, async () => {
    const [next, ...results] = JSON.parse(firstFile).results;
    const [before, after] = [results.slice(0, count), results.slice(count)];
    const mac = new Mac();
    const [storage, other] = [mac.storage(), mac.storage('other')];
    const device = await storage.device();
    for (const result of before) await storage.add([result]);
    expect(await storage.read()).toEqual(before);
    await other.device();
    for (const result of after) await other.add([result]);
    mac.files.set('progress.jsonl', mac.files.get('other.jsonl')!);

    expect(await storage.read(ids(...before))).toEqual(after);
    expect(await storage.device()).not.toBe(device);
    await storage.add([next]);
    expect(await storage.read()).toEqual([...after, next]);
  });
}

test('if somebody deletes the file while the app is open, a new one begins', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  expect(await storage.read()).toEqual([first]);
  mac.files.delete('progress.jsonl');
  expect(await storage.read(ids(first))).toEqual([]);
  await storage.add([second]);
  expect(await storage.read()).toEqual([second]);
});

const ids = (...results: Entry[]) => new Set(results.map(({ id }) => id));

const solved: NewResult = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
};

/** Stands in for the Mac app and its data folder. */
class Mac {
  readonly files = new Map<string, string>();
  /** How many characters still fit on the disk. */
  room = Infinity;
  /** Everything the page got to read. */
  handedOut = '';
  /** Between two answers, there is time for the page to go on. */
  isSlow = false;
  readonly dialogs = { save: async () => {}, choose: async () => undefined };

  /** What the page of a window uses. Every window has one of its own. */
  storage(name?: string): MacStorage {
    return new MacStorage(
      shellBehind((request) => this.answer(request)),
      name,
    );
  }

  private async answer(request: Request): Promise<unknown> {
    if (request.do !== 'read' && request.do !== 'append') throw new Error('There is no dialog');
    if (this.isSlow) await new Promise((resolve) => setTimeout(resolve));
    const content = this.files.get(request.file) ?? '';
    if (request.do === 'read') {
      if (request.from > content.length) return undefined;
      this.handedOut += content.slice(request.from);
      return content.slice(request.from);
    }
    // One byte for every character
    if (/[^\n\x20-\x7e]/.test(request.text)) throw new Error('This is not plain text');
    this.files.set(request.file, content + request.text.slice(0, this.room));
    if (request.text.length > this.room) throw new Error('The disk is full');
  }
}
