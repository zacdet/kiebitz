/** Draws a game: the curve of the review, and below it the lines of each draft. */
import { drawCurve, xOf } from '../../src/review/curve';
import type { Review } from '../../src/review/review';
import { KEPT, type Pressure } from './fading';
import type { Example } from './games';

/** What a draft makes of one game, and what that has to be compared with. */
export interface Draft {
  heading: string;
  /** What its lines show. */
  explained: string;
  pressure: Pressure;
  /** How far such lines go in ordinary games, as `bandOf` says. */
  band: number;
  /** What fits into the picture. It is the same in all of them, or nobody could compare them. */
  most: number;
  /** After which half-moves the line stands because nobody can tell. */
  stands?: readonly number[];
}

const WIDTH = 800;
/** From here to there the game goes on. To the left of it stands what the height means. */
const [START, END] = [128, WIDTH - 20];
const MARGIN = 20;
/** How high the curve and the lines are. */
const HEIGHT = 120;

/** The light colours of the app. With a ground of its own, the picture is also right on a dark page. */
const [GROUND, INK, QUIET, PALE] = ['#eeeeed', '#2c2c2d', '#5c5c5e', '#848485'];
const PRESS = 'rgb(0 0 0 / 8%)';

const PHASES = { opening: 'Eröffnung', middlegame: 'Mittelspiel', endgame: 'Endspiel' };

export function draw(
  { title, origin, expected, moments }: Example,
  { chances, phases }: Pick<Review, 'chances' | 'phases'>,
  drafts: readonly Draft[],
): string {
  const last = chances.length - 1;
  const x = (share: number) => START + (share / 100) * (END - START);
  const at = (ply: number) => x(xOf(ply, last));
  const parts: string[] = [];
  /** How far down the picture goes so far. */
  let y = 14;

  const write = (text: string, size: number, style: Style = {}) => {
    for (const line of wrapped(text, size)) {
      y += Math.round(1.4 * size);
      parts.push(label(MARGIN, y, line, { ...style, size }));
    }
  };

  /** Says what comes next, makes room for it and returns where it begins. */
  const begin = (heading: string, explained: string, ends: Ends) => {
    y += 14;
    write(heading, 15, { weight: 600 });
    write(explained, 13, { colour: QUIET });
    const top = y + 12;
    y = top + HEIGHT;
    parts.push(
      ...moments.map(({ ply }) => stroke(`M${n(at(ply))} ${top}V${y}`, PALE, 1, '3 3')),
      stroke(`M${START} ${top + HEIGHT / 2}H${END}`, PALE, 1),
      ...axis(top, ends),
    );
    return top;
  };

  write(title, 22, { weight: 600 });
  write(origin, 15, { colour: QUIET });
  y += 6;
  write(expected, 15);
  y += 28;
  parts.push(...moments.map(({ ply }, i) => circled(at(ply), y, i + 1)));

  const top = begin(
    'Kurve im Rückblick',
    'Die Gewinnchance von Weiß, wie die App sie heute zeigt.',
    {
      high: ['100 %', 'Weiß gewinnt'],
      middle: '50 %',
      low: ['0 %', 'Schwarz gewinnt'],
    },
  );
  const curve = drawCurve(chances, 'white', phases);
  for (const points of curve.stretches) {
    const line = points.map((one) => `${n(x(one.x))} ${n(top + (one.y / 100) * HEIGHT)}`).join('L');
    const [from, to] = [points[0]!, points.at(-1)!].map((one) => n(x(one.x)));
    parts.push(area(`M${from} ${y}L${line}L${to} ${y}Z`, PRESS), stroke(`M${line}`));
  }
  y += 16;
  for (const { phase, from, to } of curve.phases) {
    if (from) parts.push(stroke(`M${n(x(from))} ${top}V${y}`, PALE, 1));
    // A short one has no room for its name.
    if (to - from < 12) continue;
    parts.push(label(x(from) + (from && 5), y - 2, PHASES[phase], { size: 12, colour: QUIET }));
  }

  for (const [i, { heading, explained, pressure, band, most, stands = [] }] of drafts.entries()) {
    const top = begin(heading, explained, {
      high: [`${most}`, 'Weiß drückt'],
      middle: '0',
      low: [`${most}`, 'Schwarz drückt'],
    });
    const middle = top + HEIGHT / 2;
    for (const [side, up] of [
      ['white', 1],
      ['black', -1],
    ] as const) {
      const height = (value: number) => middle - (up * value * HEIGHT) / 2 / most;
      const isOwn = (ply: number) => (ply % 2 ? 'white' : 'black') === side;
      const points = pressure[side]
        .flatMap((value, ply) =>
          !ply || ply === last || isOwn(ply) ? [`${n(at(ply))} ${n(height(value))}`] : [],
        )
        .join('L');
      const edge = n(height(band));
      const id = `${side}${i}`;
      parts.push(
        area(`M${START} ${middle}H${END}V${edge}H${START}Z`, PRESS),
        `<clipPath id="${id}"><path d="M${START} ${edge}H${END}V${n(height(most))}H${START}Z"/></clipPath>`,
        area(`M${START} ${middle}L${points}V${middle}Z`, `${INK}59`, `clip-path="url(#${id})"`),
        stroke(`M${points}`),
        ...stands.filter(isOwn).map((ply) =>
          label(at(ply), height(pressure[side][ply]!) + (up > 0 ? -6 : 15), '+', {
            anchor: 'middle',
          }),
        ),
      );
    }
  }

  y += 20;
  parts.push(label(START - 8, y, 'Zug', { size: 13, colour: QUIET, anchor: 'end' }));
  for (let move = 1; 2 * move - 1 <= last; move += move === 1 ? 4 : 5) {
    const place = at(2 * move - 1);
    parts.push(
      stroke(`M${n(place)} ${y - 18}v5`, PALE, 1),
      label(place, y, `${move}`, { size: 13, colour: QUIET, anchor: 'middle' }),
    );
  }

  y += 14;
  for (const [i, { ply, says }] of moments.entries()) {
    y += 25;
    parts.push(
      circled(MARGIN + 10, y - 5, i + 1),
      label(MARGIN + 28, y, `${Math.ceil(ply / 2)}. Zug: ${says}`, { size: 15 }),
    );
  }
  y += 12;
  const notes = [
    `Alles klingt ab: Mit jedem neuen Zug einer Seite zählt das Frühere nur noch zu ${100 * KEPT} %.`,
    'Graues Band: Dort liegen beide Linien in gewöhnlichen Partien meistens. Dunkel ist, was darüber hinausgeht.',
  ];
  if (drafts.some(({ stands }) => stands?.length)) {
    notes.push(
      '+ Schach: Danach kann niemand gleich noch einmal ziehen. Die Linie von Entwurf A bleibt dort stehen.',
    );
  }
  for (const note of notes) write(note, 13, { colour: QUIET });
  y += 18;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${y}" width="${WIDTH}" height="${y}" font-family="system-ui, sans-serif">`,
    `<title>${title}: ${origin}</title>`,
    area(`M0 0H${WIDTH}V${y}H0Z`, GROUND),
    ...parts,
    '</svg>\n',
  ].join('\n');
}

/** What it means to be at the top, in the middle and at the bottom. */
interface Ends {
  high: [string, string];
  middle: string;
  low: [string, string];
}

function axis(top: number, { high, middle, low }: Ends): string[] {
  const place = (y: number, text: string, style: Style) =>
    label(START - 8, top + y, text, { size: 13, anchor: 'end', ...style });
  return [
    place(4, high[0], { colour: QUIET }),
    place(20, high[1], {}),
    place(HEIGHT / 2 + 4, middle, { colour: QUIET }),
    place(HEIGHT - 12, low[1], {}),
    place(HEIGHT + 4, low[0], { colour: QUIET }),
  ];
}

interface Style {
  size?: number;
  colour?: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
}

const label = (
  x: number,
  y: number,
  text: string,
  { size = 15, colour = INK, weight = 400, anchor = 'start' }: Style = {},
): string =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" fill="${colour}" text-anchor="${anchor}">${text}</text>`;

const circled = (x: number, y: number, value: number): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="10" fill="${INK}"/>` +
  label(x, y + 4.5, `${value}`, { size: 13, colour: GROUND, weight: 600, anchor: 'middle' });

const area = (d: string, fill: string, more = ''): string =>
  `<path d="${d}" fill="${fill}"${more && ` ${more}`}/>`;

const stroke = (d: string, colour = INK, width = 2, dashes = ''): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round"${dashes && ` stroke-dasharray="${dashes}"`}/>`;

/** Breaks a text into lines that fit into the picture, also with a wide font. */
function wrapped(text: string, size: number): string[] {
  const most = (WIDTH - 2 * MARGIN) / (0.52 * size);
  return text.split(' ').reduce<string[]>(
    (lines, word) => {
      const longer = `${lines.at(-1)} ${word}`.trim();
      return longer.length > most ? [...lines, word] : [...lines.slice(0, -1), longer];
    },
    [''],
  );
}

/** Finer than a tenth, nobody can see anything. */
const n = (value: number): string => `${Math.round(10 * value) / 10}`;
