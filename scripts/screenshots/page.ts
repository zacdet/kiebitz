/**
 * Made-up pages with a chess board on them, as other programs show it. They stand for the pictures
 * that people take of such programs, but nothing on them belongs to anybody else.
 */

/** What is on one board. Squares count from the top left corner of the picture, from 0 to 63. */
export interface BoardLook {
  /** Whose piece stands where, like "wK", or nothing. */
  pieces: (string | undefined)[];
  /** The pictures of the pieces, by the same names. */
  images: ReadonlyMap<string, string>;
  blackBelow: boolean;
  /** The colours of the squares. */
  light: string;
  dark: string;
  /** Some boards look like wood or marble. */
  grain: boolean;
  /** How much of its square a piece takes up. */
  pieceSize: number;
  coordinates: 'none' | 'inside' | 'outside';
  /** The squares of the last move. */
  lastMove: number[];
  lastMoveColour: string;
  /** The square of a king in check. */
  check?: number;
  arrows: { from: number; to: number; colour: string }[];
  circles: { at: number; colour: string }[];
  /** Where the piece that somebody has taken into the hand could go. */
  dots: number[];
  /** Rounded corners, in pixels, and a frame around the board. */
  corner: number;
  frame: boolean;
}

export interface Look {
  dark: boolean;
  accent: string;
  font: string;
  /** Moves of a game for the list next to the board. */
  moves: string[];
  names: [string, string];
  /** Whether a bar next to the board shows who is better. */
  bar: boolean;
}

const columnOf = (square: number) => square % 8;
const rowOf = (square: number) => Math.floor(square / 8);

/** A board of this many pixels. */
export function boardHtml(look: BoardLook, size: number): string {
  const { light, dark, blackBelow } = look;
  const at = (square: number) => `left:${columnOf(square) * 12.5}%;top:${rowOf(square) * 12.5}%`;
  const isLight = (square: number) => (columnOf(square) + rowOf(square)) % 2 === 0;
  const all = Array.from({ length: 64 }, (_, square) => square);
  const files = [...(blackBelow ? 'hgfedcba' : 'abcdefgh')];
  const ranks = [...(blackBelow ? '12345678' : '87654321')];

  const squares = all.map(
    (square) => `<i style="${at(square)};background:${isLight(square) ? light : dark}"></i>`,
  );
  const grain = look.grain
    ? `<b style="background:repeating-linear-gradient(93deg,#0001 0 3px,#fff1 5px 9px,#0000 11px 17px),
       repeating-linear-gradient(88deg,#0000 0 21px,#0001 30px 34px)"></b>`
    : '';
  const marked = [
    ...look.lastMove.map(
      (square) => `<i style="${at(square)};background:${look.lastMoveColour}"></i>`,
    ),
    look.check === undefined
      ? ''
      : `<i style="${at(look.check)};background:radial-gradient(#f00 0%,#e00c 25%,#a900 89%)"></i>`,
  ];
  const letter = `position:absolute;font-size:${size * 0.027}px;font-weight:600;line-height:1`;
  const inside =
    look.coordinates === 'inside'
      ? [
          ...ranks.map(
            (rank, i) =>
              `<u style="${letter};left:.5%;top:${i * 12.5 + 0.6}%;color:${i % 2 ? light : dark}">${rank}</u>`,
          ),
          ...files.map(
            (file, i) =>
              `<u style="${letter};right:${(7 - i) * 12.5 + 0.5}%;bottom:.6%;color:${i % 2 ? dark : light}">${file}</u>`,
          ),
        ]
      : [];
  const pieces = look.pieces.map((piece, square) =>
    piece
      ? `<i style="${at(square)};background:url('${look.images.get(piece)}') center/${look.pieceSize * 100}% no-repeat"></i>`
      : '',
  );
  const dots = look.dots.map(
    (square) => `<i style="${at(square)};background:radial-gradient(#0a03 19%,#0000 20%)"></i>`,
  );
  const board = `<div class="board" style="width:${size}px;height:${size}px;border-radius:${look.corner}px;${look.frame ? `outline:${Math.round(size / 40)}px solid ${dark}` : ''}">
    ${[...squares, grain, ...marked, ...inside, ...pieces, ...dots].join('')}${drawings(look)}</div>`;
  if (look.coordinates !== 'outside') return board;

  const edge = Math.round(size / 24);
  const cell = `display:flex;align-items:center;justify-content:center;flex:1`;
  return `<div style="display:grid;grid-template:auto ${edge}px/${edge}px auto;font-size:${edge * 0.6}px">
    <div style="display:flex;flex-direction:column">${ranks.map((rank) => `<span style="${cell}">${rank}</span>`).join('')}</div>
    ${board}<span></span>
    <div style="display:flex">${files.map((file) => `<span style="${cell}">${file}</span>`).join('')}</div></div>`;
}

/** Arrows and circles that somebody has drawn, in squares. */
function drawings({ arrows, circles }: BoardLook): string {
  const lines = arrows.map(({ from, to, colour }) => {
    const [x, y] = [columnOf(from) + 0.5, rowOf(from) + 0.5];
    const [dx, dy] = [columnOf(to) + 0.5 - x, rowOf(to) + 0.5 - y];
    const length = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const shaft = `M.1 -.08H${length - 0.35}V-.24L${length} 0L${length - 0.35} .24V.08H.1Z`;
    return `<path d="${shaft}" fill="${colour}" transform="translate(${x} ${y}) rotate(${angle})"/>`;
  });
  const rings = circles.map(
    ({ at, colour }) =>
      `<circle cx="${columnOf(at) + 0.5}" cy="${rowOf(at) + 0.5}" r=".46" fill="none" stroke="${colour}" stroke-width=".07"/>`,
  );
  if (!lines.length && !rings.length) return '';
  return `<svg viewBox="0 0 8 8">${lines.join('')}${rings.join('')}</svg>`;
}

const player = (name: string, clock: string, width: number) =>
  `<div class="player" style="width:${width}px"><em></em><span>${name}</span><time>${clock}</time></div>`;

/** A page of a website: a board, the players and the moves of the game. */
export function sitePage(look: Look, board: string, size: number): string {
  const bar = look.bar
    ? `<div style="width:${Math.round(size / 28)}px;height:${size}px;background:linear-gradient(#444 41%,#eee 41%)"></div>`
    : '';
  return html(
    look,
    `<header><strong>Schachclub</strong><span>Spielen</span><span>Lernen</span><span>Zuschauen</span></header>
     <main><section>${player(look.names[0], '4:12', size)}
       <div class="row">${bar}${board}</div>${player(look.names[1], '3:07', size)}</section>
       <aside>${moveList(look.moves)}<div class="row"><button>Remis</button><button>Aufgeben</button></div></aside></main>`,
  );
}

/** An app on a phone: the board goes from one side to the other. */
export function phonePage(look: Look, board: string, size: number): string {
  return html(
    look,
    `<div class="status"><span>9:41</span><span>5G ▮</span></div>
     <header><strong>‹</strong><span>Partie</span></header>
     ${player(look.names[0], '9:58', size)}${board}${player(look.names[1], '8:31', size)}
     <p class="moves">${look.moves.slice(0, 8).join(' ')}</p>
     <div class="row buttons"><button>Zurück</button><button>Tipp</button><button>Weiter</button></div>`,
  );
}

/** A whole screen: a menu bar, and a window with a page in front of another window. */
export function screenPage(look: Look, board: string, size: number): string {
  return html(
    look,
    `<div class="menu"><strong>Browser</strong><span>Ablage</span><span>Bearbeiten</span><span>Fenster</span><time>Mo 9:41</time></div>
     <div class="window behind"><div class="title"><em></em><em></em><em></em></div>${table()}</div>
     <div class="window"><div class="title"><em></em><em></em><em></em><span>Partie gegen ${look.names[0]}</span></div>
       <main><section>${player(look.names[0], '4:12', size)}${board}${player(look.names[1], '3:07', size)}</section>
       <aside>${moveList(look.moves)}</aside></main></div>`,
    'screen',
  );
}

/** Nothing but the board. */
export const barePage = (look: Look, board: string) =>
  html(look, `<div style="padding:40px">${board}</div>`);

/** Two boards next to each other, as in a list of games. */
export const twoBoardsPage = (look: Look, boards: string) =>
  html(look, `<header><strong>Laufende Partien</strong></header><main>${boards}</main>`);

/** Pages without any board, although some of them have squares as well. */
export const otherPages: ((look: Look) => string)[] = [
  (look) =>
    html(
      look,
      `<header><strong>Schachclub</strong></header><main><article>${prose}</article></main>`,
    ),
  (look) => html(look, `<header><strong>Termine</strong></header><main>${table()}</main>`),
  (look) =>
    html(
      look,
      `<header><strong>Bilder</strong></header><main><div class="tiles">${Array.from(
        { length: 24 },
        (_, i) => `<i style="background:hsl(${i * 47} 45% ${35 + ((i * 13) % 40)}%)"></i>`,
      ).join('')}</div></main>`,
    ),
  (look) => html(look, `<main>${crossword()}</main>`),
];

const prose = `<h1>Der Verein trifft sich dienstags</h1>${'<p>Wer mitspielen will, kommt einfach vorbei. Bretter und Uhren sind da, und jemand erklärt gern die Regeln. Danach gibt es Tee.</p>'.repeat(5)}`;

const table = () =>
  `<table>${Array.from(
    { length: 9 },
    (_, row) =>
      `<tr>${Array.from({ length: 6 }, (_, column) => `<td>${row * 17 + column * 5}</td>`).join('')}</tr>`,
  ).join('')}</table>`;

/** Black and white squares, but not in turn. */
const crossword = () =>
  `<div class="crossword">${Array.from({ length: 144 }, (_, i) => `<i style="background:${(i * 7 + (i >> 3) * 5) % 11 < 3 ? '#111' : '#fff'}"></i>`).join('')}</div>`;

const moveList = (moves: string[]) =>
  `<ol>${moves.reduce<string[]>((rows, move, i) => (i % 2 ? [...rows.slice(0, -1), `${rows.at(-1)}<span>${move}</span>`] : [...rows, `<li><span>${move}</span>`]), []).join('')}</ol>`;

function html({ dark, accent, font }: Look, body: string, name = ''): string {
  const [ground, panel, text, quiet] = dark
    ? ['#161512', '#262421', '#c8c8c8', '#777']
    : ['#f3f3f1', '#ffffff', '#333', '#888'];
  return `<!doctype html><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0 }
    body { background: ${ground}; color: ${text}; font: 15px ${font}; overflow: hidden }
    .screen { background: ${accent} }
    header, .menu, .status { display: flex; gap: 22px; padding: 12px 18px; background: ${panel}; align-items: center }
    header span { color: ${quiet} }
    main { display: flex; gap: 28px; padding: 20px }
    aside { width: 230px; background: ${panel}; padding: 10px; border-radius: 6px; align-self: start }
    ol { padding: 0 0 12px 30px; line-height: 1.7 } li span { display: inline-block; width: 86px }
    article { max-width: 560px; line-height: 1.6 } h1 { margin: 10px 0 18px } p { margin-bottom: 14px }
    .row { display: flex; gap: 8px } .buttons { justify-content: space-around; padding: 12px }
    button { background: ${accent}; color: #fff; border: 0; border-radius: 5px; padding: 9px 16px; font: inherit }
    .player { display: flex; align-items: center; gap: 10px; padding: 9px 4px }
    .player em { width: 24px; height: 24px; border-radius: 50%; background: ${accent} }
    time { margin-left: auto; font-weight: 600 } .moves { padding: 12px; color: ${quiet} }
    .menu { padding: 4px 16px; background: #eee9; color: #111; font-size: 13px }
    .window { position: absolute; left: 21%; top: 7%; background: ${ground}; border-radius: 10px; box-shadow: 0 12px 40px #0008; overflow: hidden }
    .behind { left: 3%; top: 32%; background: ${panel} } .title { display: flex; gap: 8px; padding: 11px; background: ${panel}; align-items: center }
    .title em { width: 12px; height: 12px; border-radius: 50%; background: ${quiet} } .title span { margin-left: 20px }
    td { border: 1px solid ${quiet}; padding: 9px 22px } table { border-collapse: collapse; margin: 14px }
    .tiles { display: grid; grid-template-columns: repeat(6, 120px); gap: 14px } .tiles i { height: 90px; border-radius: 5px }
    .crossword { display: grid; grid-template-columns: repeat(12, 40px); gap: 1px; background: #111; padding: 1px } .crossword i { height: 40px }
    .board { position: relative; overflow: hidden; flex: none } .board > i { position: absolute; width: 12.5%; height: 12.5% }
    .board > b, .board > svg { position: absolute; inset: 0 } .board > u { text-decoration: none }
  </style><body class="${name}">${body}`;
}
