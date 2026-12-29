/**
 * An experiment: does a line for pressure, as in football on television, show more than the curve of
 * the review? `node scripts/run.ts scripts/pressure.ts` draws six games into docs/images/, each with
 * the curve and two drafts of such a line, and says whether these are of any use. That takes neither
 * the network nor the engine: what the engine has found is in scripts/pressure/found.json. With
 * `--ask` at the end, the command asks it anew first, which takes a quarter of an hour.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { Line } from '../src/board/line';
import { lineOf, type Case } from '../src/review/cases.test-support';
import { ask, type Found } from './pressure/ask';
import { attacksIn, WEIGHTS } from './pressure/attack';
import { fading } from './pressure/fading';
import { examples, readMoves } from './pressure/games';
import { draw } from './pressure/picture';
import { reviewOf, threatsIn, withoutTrades, type Asked } from './pressure/threats';
import { LOSING, whosePressure } from './pressure/whose';
import { bandOf, judge, shareOf } from './pressure/yardstick';

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: { ask: { type: 'boolean' } },
});

const FILE = 'scripts/pressure/found.json';

const read = <Content>(file: string): Content => JSON.parse(readFileSync(file, 'utf8'));

const games = Object.fromEntries(examples.map(({ name, moves }) => [name, readMoves(moves)]));
/** The games that the review is compared with. They were drawn by lot, and one of them is among the six. */
const ordinary = Object.fromEntries(
  read<Case[]>('src/review/cases.json')
    .filter(({ game }) => !examples.some(({ lichess }) => lichess === game))
    .map((one) => [one.game, lineOf(one)]),
);

if (values.ask) {
  writeFileSync(FILE, `${JSON.stringify(await ask(ordinary, games), null, 2)}\n`);
}
const found = read<Found>(FILE);

const usual = Object.entries(ordinary).map(([id, game]) => ({ game, asked: found.ordinary[id]! }));
const drawn = examples.map((example) => {
  const [game, asked] = [games[example.name]!, found.examples[example.name]!];
  return { ...example, game, asked, review: reviewOf(game, asked.curve) };
});

for (const { name, condition, review } of drawn) {
  if (!condition || condition === 'quiet') continue;
  const { from, to } = condition;
  const chances = review.chances.slice(from, to + 1).map((chance) => chance!);
  const [lowest, highest] = [Math.min(...chances), Math.max(...chances)].map(Math.round);
  console.log(
    `${name}: from half-move ${from} to ${to}, the curve is between ${lowest} and ${highest}.`,
  );
}
console.log(
  'How often each side is beyond the band, and how many ordinary games or stretches would pass:\n',
);

type StrengthsIn = (game: Line, asked: Asked) => (number | undefined)[];

const { squares, pieces, check } = WEIGHTS;
const drafts = [
  {
    heading: 'Entwurf A: Drohungen',
    explained:
      'Was die Seite, die gerade gezogen hat, mit einem zweiten Zug gewänne, in Punkten Gewinnchance.',
    strengthsIn: threatsIn,
  },
  {
    heading: 'Entwurf B: Angriff',
    explained: `Ohne Engine gezählt: Angriffe auf Felder neben dem König (${squares}), mit Gewinn schlagbare Figuren (${pieces}), Schach (${check}).`,
    strengthsIn: attacksIn,
  },
].map((draft) => ({ ...draft, ...tryOut(draft.heading, draft.strengthsIn) }));
tryOut('Entwurf A without exchanges, only for comparison', (game, asked) =>
  withoutTrades(game, threatsIn(game, asked)),
);

let size = 0;
for (const [i, { game, asked, review, ...example }] of drawn.entries()) {
  const picture = draw(
    example,
    review,
    drafts.map(({ heading, explained, strengthsIn, band, pressures }) => {
      const highest = Math.max(...pressures.flatMap(({ white, black }) => [...white, ...black]));
      const stands = strengthsIn(game, asked).flatMap((strength, ply) =>
        ply && strength === undefined ? [ply] : [],
      );
      const most = 5 * Math.ceil(highest / 5);
      return { heading, explained, pressure: pressures[i]!, band, most, stands };
    }),
  );
  writeFileSync(`docs/images/pressure-${example.name}.svg`, picture);
  size += picture.length;
}
console.log(`${Math.round(size / 1000)} kB in docs/images/pressure-*.svg`);

/** Says whether a draft is of any use, and returns what it makes of the six games. */
function tryOut(heading: string, strengthsIn: StrengthsIn) {
  const measured = usual.map(({ game, asked }) => ({
    pressure: fading(strengthsIn(game, asked)),
    chances: reviewOf(game, asked.played).chances,
  }));
  const inOrdinary = measured.map(({ pressure }) => pressure);
  const band = bandOf(inOrdinary);
  const pressures = drawn.map(({ game, asked }) => fading(strengthsIn(game, asked)));
  console.log(`${heading} (band up to ${band.toFixed(1)})`);
  for (const [i, { name, condition }] of drawn.entries()) {
    if (!condition) continue;
    const { beyond, isMet } = judge(pressures[i]!, band, condition);
    console.log(
      `  ${name.padEnd(8)} ${isMet ? 'passes' : 'fails '} `,
      `White ${percent(beyond.white)}, Black ${percent(beyond.black)}`,
      ` ordinary: ${percent(shareOf(inOrdinary, band, condition))}`,
    );
  }
  const { losing, open, winning } = whosePressure(measured, band);
  console.log(
    `  In ordinary games ${percent(losing)} while losing (chances below ${LOSING} %),`,
    `${percent(winning)} while winning, ${percent(open)} in between\n`,
  );
  return { band, pressures };
}

function percent(share: number): string {
  return `${Math.round(100 * share)} %`.padStart(4);
}
