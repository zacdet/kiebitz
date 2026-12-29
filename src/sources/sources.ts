import strategyLicense from '../../content/strategy/LICENSE?url';
import type en from '../i18n/en/sources';
import gpl2 from './GPL-2.0.txt?url';
import scalachess from './scalachess.txt?url';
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
  license?: string;
}

interface Section {
  title: Text;
  /** Whether the app needs none of it to run. Then a link to the licence is enough. */
  isOutside?: true;
  groups: { topic: Text; works: (Work | Unnamed)[] }[];
}

const lichessPuzzles: Work = {
  name: 'Lichess puzzle database',
  url: 'https://database.lichess.org/#puzzles',
  license: 'CC0-1.0',
};

const strategyCollection: Work = {
  name: 'chess-position-analysis-results',
  // Whom the collection asks to credit
  by: 'neilgd, Liwia Jarocka, Michalina Rudzińska, Margarita Voyska, Vlad Ghita, Fiddler',
  url: 'https://github.com/neilgd/chess-position-analysis-results',
  license: 'MIT',
  licenseFile: strategyLicense,
};

/** Where Lichess has the sets of pieces. Its file `COPYING.md` says whose they are. */
const onLichess = (name: string) =>
  `https://github.com/lichess-org/lila/tree/04c1b027cd1e7bd9b38f0c098d0cc099fa07648a/public/piece/${name}`;

/** What the app consists of, apart from its own code, and what it is based on. */
export const sources: Section[] = [
  {
    title: 'puzzles',
    groups: [
      { topic: 'threeAreas', works: [lichessPuzzles] },
      { topic: 'strategy', works: [strategyCollection] },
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
        topic: 'review',
        works: [
          {
            // `src/review/phases.ts` is a translation of its `Divider`.
            name: 'scalachess',
            by: 'Thibault Duplessis',
            url: 'https://github.com/lichess-org/scalachess',
            license: 'MIT',
            licenseFile: scalachess,
            note: 'phases',
          },
        ],
      },
      {
        topic: 'openings',
        works: [
          {
            name: 'chess-openings',
            by: 'Lichess contributors',
            url: 'https://github.com/lichess-org/chess-openings',
            license: 'CC0-1.0',
          },
          {
            name: 'chess-openings-translations',
            by: 'Lichess, Wikidata',
            url: 'https://huggingface.co/datasets/Lichess/chess-openings-translations',
            license: 'CC0-1.0',
            note: 'german',
          },
        ],
      },
      { topic: 'screenshots', works: [{ text: 'trained', license: 'GPL-3.0-or-later' }] },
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
  {
    title: 'training',
    isOutside: true,
    groups: [
      {
        topic: 'pieces',
        works: [
          {
            name: 'cburnett',
            by: 'Colin M.L. Burnett',
            url: onLichess('cburnett'),
            license: 'GPL-2.0-or-later',
          },
          {
            name: 'merida',
            by: 'Armando Hernandez Marroquin',
            url: onLichess('merida'),
            license: 'GPL-2.0-or-later',
          },
          {
            name: 'celtic, fantasy, spatial, eyes',
            by: 'Maurizio Monge',
            url: 'https://github.com/maurimo/chess-art',
            license: 'MIT',
          },
          {
            name: 'firi',
            by: 'James Faure',
            url: 'https://github.com/jfaure/Firi-pieceset',
            license: 'CC-BY-4.0',
          },
          {
            name: 'kiwen-suwi',
            by: 'neverRare',
            url: onLichess('kiwen-suwi'),
            license: 'CC-BY-4.0',
          },
          {
            name: 'kosal',
            by: 'Kosal Sen',
            url: 'https://github.com/philatype/kosal',
            license: 'CC-BY-4.0',
          },
          { name: 'totoy', by: 'Kosal Sen', url: onLichess('totoy'), license: 'CC-BY-4.0' },
          {
            name: 'papercut',
            by: 'Nikolay Anzarov',
            url: onLichess('papercut'),
            license: 'CC-BY-4.0',
          },
          {
            name: 'chessnut',
            by: 'Alexis Luengas',
            url: 'https://github.com/LexLuengas/chessnut-pieces',
            license: 'Apache-2.0',
          },
          {
            name: 'mpchess',
            by: 'Maxime Chupin',
            url: onLichess('mpchess'),
            license: 'GPL-3.0-or-later',
          },
          {
            name: 'letter',
            by: 'usolando',
            url: onLichess('letter'),
            license: 'AGPL-3.0-or-later',
          },
          {
            name: 'pirouetti',
            by: 'pirouetti',
            url: onLichess('pirouetti'),
            license: 'AGPL-3.0-or-later',
          },
          {
            name: 'pixel',
            by: 'therealqtpi',
            url: onLichess('pixel'),
            license: 'AGPL-3.0-or-later',
          },
          { name: 'rhosgfx', by: 'RhosGFX', url: onLichess('rhosgfx'), license: 'CC0-1.0' },
          {
            name: 'mindthecheck, mindthecheck-staunton',
            by: 'Massimo Quagliani (MindTheCheck)',
            url: 'https://github.com/maxqua72/mtc-pieces',
            license: 'CC-BY-SA-4.0',
          },
          {
            name: 'svelte-chess',
            by: 'Daniel Sharkov',
            url: 'https://github.com/DanielSharkov/svelte-chess',
            license: 'MIT',
          },
          {
            name: 'gnome-chess',
            by: 'Alexey Kryukov',
            url: 'https://github.com/GNOME/gnome-chess',
            license: 'GPL-2.0-or-later',
          },
        ],
      },
      {
        topic: 'icons',
        works: [
          {
            name: '@fortawesome/fontawesome-free',
            by: 'The Font Awesome Team',
            url: 'https://fontawesome.com',
            license: 'CC-BY-4.0',
          },
          {
            name: '@mdi/svg',
            by: 'Austin Andrews',
            url: 'https://pictogrammers.com/library/mdi',
            license: 'Apache-2.0',
          },
          {
            name: '@material-symbols/svg-400',
            by: 'Google',
            url: 'https://github.com/google/material-design-icons',
            license: 'Apache-2.0',
          },
          {
            name: '@tabler/icons',
            by: 'Paweł Kuna',
            url: 'https://github.com/tabler/tabler-icons',
            license: 'MIT',
          },
          {
            name: '@fontsource/noto-sans-symbols-2',
            by: 'Google',
            url: 'https://fontsource.org/fonts/noto-sans-symbols-2',
            license: 'OFL-1.1',
          },
          {
            name: 'dejavu-fonts-ttf',
            by: 'DejaVu',
            url: 'https://dejavu-fonts.github.io',
            license: 'Bitstream-Vera',
          },
        ],
      },
      {
        topic: 'signs',
        works: [
          {
            name: 'Fontsource',
            by: 'Open Sans, Roboto, Lato, Montserrat, Inter, Source Sans 3, PT Sans, Noto Sans, Arimo, Merriweather, PT Serif',
            url: 'https://fontsource.org',
            license: 'OFL-1.1',
          },
        ],
      },
      { topic: 'positions', works: [lichessPuzzles, strategyCollection] },
      { topic: 'boards', works: [{ text: 'own', license: 'GPL-3.0-or-later' }] },
      {
        topic: 'testPieces',
        works: [
          {
            name: 'gnome-chess-simple',
            by: 'World Wide Web Consortium',
            url: 'https://github.com/GNOME/gnome-chess/tree/0d14f8a6f00f85fac90cb435e52bc7945cf563c5/data/pieces/simple',
            license: 'W3C-19980720',
          },
          {
            name: 'xboard',
            by: 'The authors of GNU XBoard',
            url: 'https://www.gnu.org/software/xboard',
            license: 'GPL-3.0-or-later',
          },
          {
            name: 'chess-and-chains',
            by: 'Tim von Trostorff',
            url: 'https://github.com/n05a-design/chess-and-chains/tree/1c369793ff9fff2b4cd2dc5f434170e6101cbb43',
            license: 'MPL-2.0',
          },
        ],
      },
    ],
  },
];
