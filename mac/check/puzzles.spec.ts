import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Pack } from '../../src/exercise/puzzle';
import demo from '../../src/i18n/en/demo';
import names from '../../src/i18n/en/practice';
import { exercises } from '../../src/practice/exercises';
import { toFile } from '../../src/progress/file';
import type { Result } from '../../src/progress/result';
import { expect, test } from './app';

/** How many puzzles each pack has, by the name of its file, like "tactics-0700". */
const packs = Object.fromEntries(
  ['content/puzzles', 'content/strategy'].flatMap((folder) =>
    readdirSync(folder)
      .filter((file) => file.endsWith('.json'))
      .map((file) => {
        const { puzzles }: Pack = JSON.parse(readFileSync(join(folder, file), 'utf8'));
        return [basename(file, '.json'), puzzles.length];
      }),
  ),
);

test('every pack of puzzles arrives in the window', async ({ mac }) => {
  // For a puzzle that it does not know, the app looks through all packs of its area.
  const file = join(mac.home, 'missed.json');
  writeFileSync(file, toFile(missed('tactics', 'calculation', 'endgame', 'strategy')));
  const app = await mac.start();
  await app.toProfile();
  await app.click('In total: 0');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('New results: 4');

  await app.evaluate(() => {
    const arrived: Record<string, number> = {};
    const { fetch } = window;
    window.fetch = async (...request) => {
      const response = await fetch(...request);
      const { puzzles }: Pack = await response.clone().json();
      arrived[String(request[0])] = puzzles.length;
      return response;
    };
    Object.assign(window, { arrived });
  });
  await app.click('Freibauer');
  await app.click('Practise');
  await app.click('Repeat');
  await app.shows('Only a newer version of Freibauer knows these puzzles.');

  const arrived = await app.evaluate(() => (window as unknown as { arrived: object }).arrived);
  const named = Object.entries(arrived).map(([address, count]) => {
    // The build adds a part to the name that depends on the content.
    return [/([a-z]+(-\d+)?)-[\w-]{8}\.json$/.exec(address)![1], count];
  });
  expect(Object.fromEntries(named)).toEqual(packs);
  console.log(`    ${named.length} packs have arrived`);
});

test('an exercise of every area begins, and its first puzzle can be solved', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.click('Practise');
  for (const [area, [exercise]] of Map.groupBy(exercises, ({ area }) => area)) {
    const name = names[exercise!.key];
    await app.click(name);
    // Before the first round of an exercise, the app shows what it is about.
    await app.click(demo.skip);
    await app.shows(`${names[area]}: ${name}`);
    await app.solvePuzzle();
    await app.click('Practise');
  }
});

/** Results of puzzles that nobody knows, one of each of these areas. They are due by now. */
const missed = (...areas: Result['puzzle']['area'][]): Result[] =>
  areas.map((area, i) => ({
    version: 1,
    id: `missed-${i}`,
    device: 'test',
    time: i,
    kind: 'mixed',
    round: 'the first',
    puzzle: { id: `unknown-${i}`, rating: 1500, deviation: 80, area },
    solved: false,
    duration: 5000,
  }));
