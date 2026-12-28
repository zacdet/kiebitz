import strategyLicense from '../../content/strategy/LICENSE?url';
import type en from '../i18n/en/sources';
import gpl2 from './GPL-2.0.txt?url';
import vite from './vite.txt?url';

type Text = keyof typeof en;

/** Something others have made. */
export interface Work {
  /** Packages have the name under which one can find them. */
  name: string;
  by?: string;
  url?: string;
  /** As in https://spdx.org/licenses */
  license?: string;
  /** Where the text of the licence is, unless it is in `licenses.json` like that of a package. */
  licenseFile?: string;
  /** What else there is to say about it. */
  note?: Text;
}

/** Something without an author to name. */
export interface Unnamed {
  text: Text;
}

/** What the app consists of, apart from its own code, and what it is based on. */
export const sources: { title: Text; groups: { topic: Text; works: (Work | Unnamed)[] }[] }[] = [
  {
    title: 'puzzles',
    groups: [
      {
        topic: 'threeAreas',
        works: [
          {
            name: 'Lichess puzzle database',
            url: 'https://database.lichess.org/#puzzles',
            license: 'CC0-1.0',
          },
        ],
      },
      {
        topic: 'strategy',
        works: [
          {
            name: 'chess-position-analysis-results',
            // Whom the collection asks to credit
            by: 'neilgd, Liwia Jarocka, Michalina Rudzińska, Margarita Voyska, Vlad Ghita, Fiddler',
            url: 'https://github.com/neilgd/chess-position-analysis-results',
            license: 'MIT',
            licenseFile: strategyLicense,
          },
        ],
      },
      { topic: 'demos', works: [{ text: 'own' }, { text: 'opening' }, { text: 'classic' }] },
    ],
  },
  {
    title: 'parts',
    groups: [
      {
        topic: 'board',
        works: [
          {
            name: '@lichess-org/chessground',
            by: 'Lichess',
            url: 'https://github.com/lichess-org/chessground',
            license: 'GPL-3.0-or-later',
          },
        ],
      },
      {
        topic: 'pieces',
        works: [
          {
            name: 'Cburnett',
            by: 'Colin M.L. Burnett',
            url: 'https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces',
            license: 'GPL-2.0-or-later',
            licenseFile: gpl2,
          },
        ],
      },
      {
        topic: 'rules',
        works: [
          {
            name: 'chessops',
            by: 'Niklas Fiekas',
            url: 'https://github.com/niklasf/chessops',
            license: 'GPL-3.0-or-later',
          },
          {
            name: '@badrap/result',
            by: 'Badrap',
            url: 'https://github.com/badrap/result',
            license: 'MIT',
          },
        ],
      },
      {
        topic: 'engine',
        works: [
          {
            name: 'stockfish',
            // The first two as in its package.json, the others as at the beginning of its file
            by: 'Nathan Rugg, Chess.com, T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors',
            url: 'https://github.com/nmrugg/stockfish.js/tree/v19.0.2',
            license: 'GPL-3.0',
            note: 'changedEngine',
          },
          {
            // What the engine judges positions with. It is inside the engine.
            name: 'nn-61e7af4bb97d',
            by: 'Chris Bao (sscg13)',
            url: 'https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d',
            license: 'CC0-1.0',
          },
        ],
      },
      {
        topic: 'interface',
        works: [
          {
            name: 'svelte',
            by: 'Svelte Contributors',
            url: 'https://svelte.dev',
            license: 'MIT',
          },
          {
            // It puts the app together, and adds what loads a part of it later on. It leaves itself
            // out of `licenses.json`.
            name: 'vite',
            by: 'VoidZero, Vite contributors',
            url: 'https://vite.dev',
            license: 'MIT',
            licenseFile: vite,
          },
        ],
      },
    ],
  },
  {
    title: 'books',
    groups: [
      {
        topic: 'tactics',
        works: [
          { name: 'The Woodpecker Method', by: 'Axel Smith, Hans Tikkanen' },
          { name: 'Think Like a Grandmaster', by: 'Alexander Kotov' },
          { name: 'Grandmaster Preparation: Calculation', by: 'Jacob Aagaard' },
        ],
      },
      {
        topic: 'strategy',
        works: [
          { name: 'How to Reassess Your Chess', by: 'Jeremy Silman' },
          { name: 'My System & Chess Praxis', by: 'Aron Nimzowitsch' },
          { name: 'Logical Chess: Move by Move', by: 'Irving Chernev' },
          { name: 'Pawn Structure Chess', by: 'Andrew Soltis' },
        ],
      },
      {
        topic: 'endgame',
        works: [
          { name: '100 Endgames You Must Know', by: 'Jesus de la Villa' },
          { name: 'Dvoretsky’s Endgame Manual', by: 'Mark Dvoretsky' },
          { name: 'Silman’s Complete Endgame Course', by: 'Jeremy Silman' },
        ],
      },
    ],
  },
];
