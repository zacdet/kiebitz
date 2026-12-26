import type en from '../i18n/en/sources';

type Text = keyof typeof en;

/** Something others have made. */
export interface Work {
  name: string;
  by?: string;
  url?: string;
  /** As in https://spdx.org/licenses */
  license?: string;
  /** Its name as a package, if it is one. */
  package?: string;
}

/** What the app consists of, apart from its own code, and what it is based on. */
export const sources: { title: Text; groups: { title: Text; works: Work[] }[] }[] = [
  {
    title: 'puzzles',
    groups: [
      {
        title: 'chosen',
        works: [
          {
            name: 'Lichess puzzle database',
            url: 'https://database.lichess.org/#puzzles',
            license: 'CC0-1.0',
          },
        ],
      },
    ],
  },
  {
    title: 'parts',
    groups: [
      {
        title: 'board',
        works: [
          {
            name: 'chessground',
            by: 'Lichess',
            url: 'https://github.com/lichess-org/chessground',
            license: 'GPL-3.0-or-later',
            package: '@lichess-org/chessground',
          },
        ],
      },
      {
        title: 'pieces',
        works: [
          {
            name: 'Cburnett',
            by: 'Colin M.L. Burnett',
            url: 'https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces',
            license: 'GPL-2.0-or-later',
          },
        ],
      },
      {
        title: 'rules',
        works: [
          {
            name: 'chessops',
            by: 'Niklas Fiekas',
            url: 'https://github.com/niklasf/chessops',
            license: 'GPL-3.0-or-later',
            package: 'chessops',
          },
          {
            name: '@badrap/result',
            by: 'Badrap',
            url: 'https://github.com/badrap/result',
            license: 'MIT',
            package: '@badrap/result',
          },
        ],
      },
      {
        title: 'interface',
        works: [
          {
            name: 'Svelte',
            by: 'Svelte Contributors',
            url: 'https://svelte.dev',
            license: 'MIT',
            package: 'svelte',
          },
        ],
      },
    ],
  },
  {
    title: 'books',
    groups: [
      {
        title: 'tactics',
        works: [
          { name: 'The Woodpecker Method', by: 'Axel Smith, Hans Tikkanen' },
          { name: 'Think Like a Grandmaster', by: 'Alexander Kotov' },
          { name: 'Grandmaster Preparation: Calculation', by: 'Jacob Aagaard' },
        ],
      },
      {
        title: 'strategy',
        works: [
          { name: 'How to Reassess Your Chess', by: 'Jeremy Silman' },
          { name: 'My System & Chess Praxis', by: 'Aron Nimzowitsch' },
          { name: 'Logical Chess: Move by Move', by: 'Irving Chernev' },
          { name: 'Pawn Structure Chess', by: 'Andrew Soltis' },
        ],
      },
      {
        title: 'endgame',
        works: [
          { name: '100 Endgames You Must Know', by: 'Jesus de la Villa' },
          { name: 'Dvoretsky’s Endgame Manual', by: 'Mark Dvoretsky' },
          { name: 'Silman’s Complete Endgame Course', by: 'Jeremy Silman' },
        ],
      },
    ],
  },
];
