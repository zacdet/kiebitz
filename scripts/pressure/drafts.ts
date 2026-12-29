import type { Line } from '../../src/board/line';
import cases from '../../src/review/cases.json';
import { lineOf } from '../../src/review/cases.test-support';
import type { Found } from './ask';
import { attacksIn, WEIGHTS } from './attack';
import { fading, type Pressure } from './fading';
import known from './found.json';
import { examples, readMoves } from './games';
import { draw } from './picture';
import { reviewOf, threatsIn, type Asked } from './threats';
import { bandOf } from './yardstick';

/** All games that the engine is asked about, under the same names as in `found.json`. */
export const games: Record<'ordinary' | 'examples', Record<string, Line>> = {
  /**
   * The games that the review is compared with, apart from the one that is among the six. They were
   * chosen by lot. If another one joins them there, it stays out, or the band would change.
   */
  ordinary: Object.fromEntries(
    cases.filter(({ game }) => game in known.ordinary).map((one) => [one.game, lineOf(one)]),
  ),
  /** The six that there are pictures of. */
  examples: Object.fromEntries(examples.map(({ name, moves }) => [name, readMoves(moves)])),
};

/** How hard every half-move of a game presses, for whoever has made it, unless nobody can tell. */
type StrengthsIn = (game: Line, asked: Asked) => (number | undefined)[];

const { squares, pieces, check } = WEIGHTS;

/** What a line for pressure could show. */
export const drafts: {
  name: string;
  heading: string;
  explained: string;
  strengthsIn: StrengthsIn;
}[] = [
  {
    name: 'A',
    heading: 'Entwurf A: Drohungen',
    explained:
      'Was die Seite, die gerade gezogen hat, mit einem zweiten Zug gewänne, in Punkten Gewinnchance.',
    strengthsIn: threatsIn,
  },
  {
    name: 'B',
    heading: 'Entwurf B: Angriff',
    explained: `Ohne Engine gezählt: Angriffe auf Felder neben dem König (${squares}), mit Gewinn schlagbare Figuren (${pieces}), Schach (${check}).`,
    strengthsIn: attacksIn,
  },
];

/** What a draft makes of all these games, and how far its lines go in the ordinary ones. */
export function tryOut(strengthsIn: StrengthsIn, found: Found) {
  const pressures = (kind: keyof typeof games): Pressure[] =>
    Object.entries(games[kind]).map(([name, game]) =>
      fading(strengthsIn(game, found[kind][name]!)),
    );
  const ordinary = pressures('ordinary');
  return { ordinary, examples: pressures('examples'), band: bandOf(ordinary) };
}

/** Draws the six games, each with the curve of the review and with both drafts. */
export function drawAll(found: Found): { name: string; picture: string }[] {
  const tried = drafts.map((draft) => {
    const { examples, band } = tryOut(draft.strengthsIn, found);
    const highest = Math.max(...examples.flatMap(({ white, black }) => [...white, ...black]));
    return { ...draft, pressures: examples, band, most: 5 * Math.ceil(highest / 5) };
  });
  return examples.map((example, i) => {
    const { name } = example;
    const [game, asked] = [games.examples[name]!, found.examples[name]!];
    const picture = draw(
      example,
      reviewOf(game, asked.curve),
      tried.map(({ strengthsIn, pressures, ...draft }) => {
        const stands = strengthsIn(game, asked).flatMap((strength, ply) =>
          ply && strength === undefined ? [ply] : [],
        );
        return { ...draft, pressure: pressures[i]!, stands };
      }),
    );
    return { name, picture };
  });
}
