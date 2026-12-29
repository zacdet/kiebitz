import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { ENGINE_VERSION, type Engine } from '../src/engine/engine';
import { readFinding } from '../src/why/cases.test-support';
import { play } from '../src/why/play.test-support';
import { KnownEvaluations } from './evaluations';
import { whyItWasABlunder } from './sample';

/** White has a knight more, and a pawn could take it on its new square. */
const blunder = play('5k2/5ppp/3p4/8/8/3N4/5PPP/6K1 b - - 0 1', 'f8g8 d3e5');
const before = '6k1/5ppp/3p4/8/8/3N4/5PPP/6K1 w - - 1 2';
const after = '6k1/5ppp/3p4/4N3/8/8/5PPP/6K1 b - - 2 2';
const best = 'd3b4 h7h6 h2h3 g8h7 g1h2';
const reply = 'd6e5 h2h3 h7h6 g1f1 g8h7';

const drawn = { id: 'aaaaaaaa#2', elo: 1534, strength: 1200 };

/** An engine that remembers at how many positions somebody made it look. */
function engineThatFinds(best: string, reply: string) {
  const asked: number[] = [];
  const search: Engine['search'] = ({ turn }, nodes) => {
    asked.push(nodes);
    const found = turn === 'white' ? { cp: 400, moves: best } : { cp: 150, moves: reply };
    return Promise.resolve(readFinding(found));
  };
  return { asked, search };
}

const emptyFile = () => {
  const folder = mkdtempSync(join(tmpdir(), 'freibauer-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  return join(folder, 'evaluations.jsonl');
};

const linesOf = (file: string) => readFileSync(file, 'utf8').trim().split('\n');

/** What the app says about the blunder. */
const saysWith = (evaluations: KnownEvaluations, engine: Engine, id = drawn.id) =>
  evaluations.with({ ...drawn, id }, engine, (engine) =>
    whyItWasABlunder(blunder, engine, drawn.elo),
  );

/** Every time, somebody opens the file anew. */
const saidWith = (file: string, engine: Engine) => saysWith(new KnownEvaluations(file), engine);

test('what the engine has found about a blunder goes into a file, with how strong the player is', async () => {
  const file = emptyFile();
  await saidWith(file, engineThatFinds(best, reply));
  const found = [
    { position: before, cp: 400, moves: best },
    { position: after, cp: 150, moves: reply },
  ];
  expect(linesOf(file).map((line) => JSON.parse(line) as unknown)).toEqual([
    {
      ...drawn,
      engine: ENGINE_VERSION,
      evaluations: [
        { kind: 'evaluation', nodes: 1_000_000, found },
        { kind: 'evaluation', nodes: 2_000_000, found },
      ],
    },
  ]);
});

test('whoever has that file does not have to ask the engine again', async () => {
  const file = emptyFile();
  const first = await saidWith(file, engineThatFinds(best, reply));
  const content = readFileSync(file, 'utf8');
  const engine = engineThatFinds('d3b2', 'g7g6');
  expect(await saidWith(file, engine)).toEqual(first);
  expect(engine.asked).toEqual([]);
  expect(readFileSync(file, 'utf8'), 'nothing is new').toBe(content);
});

test('it counts the moves about which the engine had to be asked', async () => {
  const file = emptyFile();
  const engine = engineThatFinds(best, reply);
  await saidWith(file, engine);
  const evaluations = new KnownEvaluations(file);
  await saysWith(evaluations, engine);
  expect(evaluations.asked).toBe(0);
  await saysWith(evaluations, engine, 'bbbbbbbb#2');
  await saysWith(evaluations, engine, 'cccccccc#2');
  expect(evaluations.asked).toBe(2);
});

test('a reason that somebody has added since only needs what is not there yet', async () => {
  const file = emptyFile();
  const first = await saidWith(file, engineThatFinds(best, reply));
  // Without a reason, the engine does not look a second time.
  const { evaluations, ...rest } = JSON.parse(linesOf(file)[0]!) as { evaluations: object[] };
  const written = `${JSON.stringify({ ...rest, evaluations: evaluations.slice(0, 1) })}\n`;
  writeFileSync(file, written);

  const engine = engineThatFinds(best, reply);
  expect(await saidWith(file, engine)).toEqual(first);
  expect(engine.asked).toEqual([2_000_000, 2_000_000]);
  expect(linesOf(file)).toHaveLength(2);
  expect(readFileSync(file, 'utf8').startsWith(written), 'what was there stays').toBe(true);

  const again = engineThatFinds('d3b2', 'g7g6');
  expect(await saidWith(file, again)).toEqual(first);
  expect(again.asked).toEqual([]);
});

test('what another version of the engine has found does not count', async () => {
  const file = emptyFile();
  await saidWith(file, engineThatFinds(best, reply));
  writeFileSync(file, readFileSync(file, 'utf8').replace(`"${ENGINE_VERSION}"`, '"1.0.0"'));
  const engine = engineThatFinds(best, reply);
  await saidWith(file, engine);
  expect(engine.asked).toHaveLength(4);
});
