/**
 * An experiment: does a line for pressure, as in football on television, show more than the curve of
 * the review? `node scripts/run.ts scripts/pressure.ts` draws six games into docs/images/, each with
 * the curve and two drafts of such a line, and says whether these are of any use. That takes neither
 * the network nor the engine: what the engine has found is in scripts/pressure/found.json. With `ask`
 * at the end, the command asks it anew first, which takes about ten minutes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Line } from '../src/board/line';
import { foundIn, lineOf, type Case } from '../src/review/cases.test-support';
import { review } from '../src/review/review';
import { ask, type Found } from './pressure/ask';
import { attacksIn } from './pressure/attack';
import { fading, type Pressure } from './pressure/fading';
import { examples, readMoves } from './pressure/games';
import { draw } from './pressure/picture';
import { byStanding } from './pressure/standing';
import { chancesIn, threatsIn, withoutTrades, type Asked } from './pressure/threats';
import { bandOf, judge, shareOf } from './pressure/yardstick';

const FILE = 'scripts/pressure/found.json';

const read = <Content>(file: string): Content => JSON.parse(readFileSync(file, 'utf8'));

const games = Object.fromEntries(examples.map(({ name, moves }) => [name, readMoves(moves)]));
/** The games that the review is compared with. They were drawn by lot, and one of them is among the six. */
const ordinary = Object.fromEntries(
  read<Case[]>('src/review/cases.json')
    .filter(({ game }) => !examples.some(({ lichess }) => lichess === game))
    .map((one) => [one.game, lineOf(one)]),
);

if (process.argv[3] === 'ask') {
  writeFileSync(FILE, `${JSON.stringify(await ask(ordinary, games), null, 2)}\n`);
}
const found = read<Found>(FILE);

const reviews = Object.fromEntries(
  Object.entries(games).map(([name, game]) => {
    const { curve } = found.examples[name]!;
    return [name, review(game, foundIn({ found: curve, firstChoices: [], moves: '' }))];
  }),
);

for (const { name, condition } of examples) {
  if (!condition || condition === 'quiet') continue;
  const { from, to } = condition;
  const chances = reviews[name]!.chances.slice(from, to + 1).map((chance) => chance!);
  const [lowest, highest] = [Math.min(...chances), Math.max(...chances)].map(Math.round);
  console.log(
    `${name}: from half-move ${from} to ${to}, the curve is between ${lowest} and ${highest}.\n`,
  );
}

type Strengths = (number | undefined)[];

const drafts = [
  {
    heading: 'Entwurf A: Drohungen',
    explained:
      'Was die Seite, die gerade gezogen hat, mit einem zweiten Zug gewänne, in Punkten Gewinnchance.',
    strengthsIn: threatsIn,
  },
  {
    heading: 'Entwurf B: Angriff',
    explained:
      'Ohne Engine gezählt: Angriffe auf Felder neben dem König (1), mit Gewinn schlagbare Figuren (3), Schach (6).',
    strengthsIn: attacksIn,
  },
].map(({ heading, explained, strengthsIn }) => {
  const { band, pressures } = tryOut(heading, strengthsIn);
  const highest = Math.max(
    ...Object.values(pressures).flatMap(({ white, black }) => [...white, ...black]),
  );
  return { heading, explained, strengthsIn, band, pressures, most: 5 * Math.ceil(highest / 5) };
});
tryOut('Entwurf A, only for comparison: without exchanges', (game, asked) =>
  withoutTrades(game, threatsIn(game, asked)),
);

for (const example of examples) {
  const { name } = example;
  const file = `docs/images/pressure-${name}.svg`;
  const picture = draw(
    example,
    reviews[name]!,
    drafts.map(({ strengthsIn, pressures, ...draft }) => ({
      ...draft,
      pressure: pressures[name]!,
      stands: strengthsIn(games[name]!, found.examples[name]!).flatMap((strength, ply) =>
        ply && strength === undefined ? [ply] : [],
      ),
    })),
  );
  writeFileSync(file, picture);
  console.log(`${(picture.length / 1000).toFixed(0).padStart(3)} kB  ${file}`);
}

/** Says whether a draft is of any use, and returns what it makes of the six games. */
function tryOut(heading: string, strengthsIn: (game: Line, asked: Asked) => Strengths) {
  const usual = Object.entries(ordinary).map(([id, game]) =>
    fading(strengthsIn(game, found.ordinary[id]!)),
  );
  const band = bandOf(usual);
  console.log(`${heading} (band up to ${band.toFixed(1)})`);
  const { losing, open, winning } = byStanding(
    Object.entries(ordinary).map(([id, game], i) => ({
      pressure: usual[i]!,
      chances: chancesIn(game, found.ordinary[id]!.played),
    })),
    band,
  );
  const pressures: Record<string, Pressure> = {};
  for (const { name, condition } of examples) {
    const pressure = fading(strengthsIn(games[name]!, found.examples[name]!));
    pressures[name] = pressure;
    if (!condition) continue;
    const { beyond, isMet } = judge(pressure, band, condition);
    const share = percent(shareOf(usual, band, condition));
    console.log(
      `  ${name.padEnd(8)} ${isMet ? 'passes' : 'fails '} `,
      `beyond the band: White ${percent(beyond.white)}, Black ${percent(beyond.black)}.`,
      condition === 'quiet'
        ? `${share} of ${usual.length} ordinary games would pass.`
        : `${share} of all stretches as long as this in ordinary games would pass.`,
    );
  }
  console.log(
    '  In ordinary games, a side is beyond the band',
    `${percent(losing)} of the time while it is losing (chances below 25 %),`,
    `${percent(winning)} while it is winning (above 75 %) and ${percent(open)} in between.\n`,
  );
  return { band, pressures };
}

function percent(share: number): string {
  return `${Math.round(100 * share)} %`;
}
