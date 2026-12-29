/**
 * An experiment: does a line for pressure, as in football on television, show more than the curve of
 * the review? `node scripts/run.ts scripts/pressure.ts` draws six games into docs/images/, each with
 * the curve and two drafts of such a line, and says whether these are of any use. That takes neither
 * the network nor the engine: what the engine has found is in scripts/pressure/found.json. With
 * `--ask` at the end, the command asks it anew first, which took 25 minutes on a busy Mac.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ask, type Found } from './pressure/ask';
import { drafts, drawAll, games, tryOut } from './pressure/drafts';
import { examples } from './pressure/games';
import { reviewOf, threatsIn, withoutTrades } from './pressure/threats';
import { LOSING, whosePressure } from './pressure/whose';
import { judge, shareOf } from './pressure/yardstick';

const { values } = parseArgs({
  args: process.argv.slice(3),
  options: { ask: { type: 'boolean' } },
});

const FILE = 'scripts/pressure/found.json';

if (values.ask) {
  const anew = await ask(games.ordinary, games.examples);
  writeFileSync(FILE, `${JSON.stringify(anew, null, 2)}\n`);
}
const found: Found = JSON.parse(readFileSync(FILE, 'utf8'));

for (const { name, condition } of examples) {
  if (!condition || condition === 'quiet') continue;
  const { from, to } = condition;
  const { chances } = reviewOf(games.examples[name]!, found.examples[name]!.curve);
  const there = chances.slice(from, to + 1).map((chance) => chance!);
  const [lowest, highest] = [Math.min(...there), Math.max(...there)].map(Math.round);
  console.log(
    `${name}: from half-move ${from} to ${to}, the curve is between ${lowest} and ${highest}.\n`,
  );
}

const usual = Object.entries(games.ordinary).map(
  ([id, game]) => reviewOf(game, found.ordinary[id]!.played).chances,
);
/** This one is not drawn, and its verdict does not count. It shows how much trades matter in draft A. */
const comparison: Pick<(typeof drafts)[number], 'name' | 'strengthsIn'> = {
  name: 'A, no trades',
  strengthsIn: (game, asked) => withoutTrades(game, threatsIn(game, asked)),
};
const columns = [...drafts, comparison].map(factsAbout);
for (const what of Object.keys(columns[0]!)) {
  console.log(what.padEnd(48), ...columns.map((facts) => facts[what]!.padStart(14)));
}

let size = 0;
for (const { name, picture } of drawAll(found)) {
  writeFileSync(`docs/images/pressure-${name}.svg`, picture);
  size += picture.length;
}
console.log(`\n${Math.round(size / 1000)} kB in docs/images/pressure-*.svg`);

/** Whether a draft is of any use, and what is behind that. All shares are in percent. */
function factsAbout({ name, strengthsIn }: typeof comparison): Record<string, string> {
  const { ordinary, examples: pressures, band } = tryOut(strengthsIn, found);
  const facts: Record<string, string> = {
    'Half-moves beyond the band, in percent': name,
    'end of the band': band.toFixed(1),
  };
  for (const [i, { name, condition }] of examples.entries()) {
    if (!condition) continue;
    const { beyond, isMet } = judge(pressures[i]!, band, condition);
    facts[name] = isMet ? 'passes' : 'fails';
    facts[`${name}: White`] = percent(beyond.white);
    facts[`${name}: Black`] = percent(beyond.black);
    const others = condition === 'quiet' ? 'games' : 'stretches';
    facts[`ordinary ${others} that would pass`] = percent(shareOf(ordinary, band, condition));
  }
  const judged = ordinary.map((pressure, i) => ({ pressure, chances: usual[i]! }));
  const { losing, open, winning } = whosePressure(judged, band);
  facts[`ordinary games: while losing (chances below ${LOSING})`] = percent(losing);
  facts['ordinary games: while winning'] = percent(winning);
  facts['ordinary games: in between'] = percent(open);
  return facts;
}

function percent(share: number): string {
  return `${Math.round(100 * share)}`;
}
