/**
 * The chess pieces that the recogniser of screenshots has learned from, and those in the pictures
 * that test it. All of them are free, also for commercial use, and none is in the app itself. Every
 * address names one commit, so the same pieces come back years later.
 */
export interface PieceSet {
  name: string;
  /** Where the picture of a piece lies. */
  address: (piece: PieceName) => string;
  /**
   * Whether the recogniser has never seen it: neither while it learned nor while its limits were
   * set. Only such sets tell how it copes with a program nobody has thought of.
   */
  unknown?: true;
}

/** A side and a piece, like "wK" for the white king. */
export type PieceName = `${'w' | 'b'}${'K' | 'Q' | 'R' | 'B' | 'N' | 'P'}`;

export const pieceNames = (['w', 'b'] as const).flatMap((side) =>
  (['K', 'Q', 'R', 'B', 'N', 'P'] as const).map((role): PieceName => `${side}${role}`),
);

/** What it is called, like "white" and "king". */
function wordsFor(piece: PieceName): [side: string, role: string] {
  const roles = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
  return [piece[0] === 'w' ? 'white' : 'black', roles[piece[1] as keyof typeof roles]];
}

const capitalised = (side: string, role: string) => side + role[0]!.toUpperCase() + role.slice(1);

const onGitHub = (repository: string, commit: string, path: string) =>
  `https://raw.githubusercontent.com/${repository}/${commit}/${path}`;

const fromLichess = (name: string): PieceSet => ({
  name,
  address: (piece) =>
    onGitHub(
      'lichess-org/lila',
      '04c1b027cd1e7bd9b38f0c098d0cc099fa07648a',
      `public/piece/${name}/${piece}.svg`,
    ),
});

const byMindTheCheck = (name: string): PieceSet => ({
  name,
  address: (piece) =>
    onGitHub(
      'maxqua72/mtc-pieces',
      '0e94ea48db99012a4055a7c34b268e82d9df47aa',
      `svg/${name}/${piece}.svg`,
    ),
  unknown: true,
});

export const pieceSets: PieceSet[] = [
  ...['cburnett', 'merida', 'celtic', 'fantasy', 'spatial', 'firi', 'kiwen-suwi'].map(fromLichess),
  ...['letter', 'mpchess', 'pirouetti', 'pixel', 'rhosgfx'].map(fromLichess),
  ...['kosal', 'totoy', 'papercut', 'chessnut'].map(fromLichess),
  {
    name: 'eyes',
    address: (piece) =>
      onGitHub(
        'maurimo/chess-art',
        '18baed27e8a2a721f1d60e7e27452166b3e20c1b',
        `fancy/eyes/${piece.toLowerCase()}.svg`,
      ),
  },
  ...['mindthecheck', 'mindthecheck-staunton'].map(byMindTheCheck),
  {
    name: 'svelte-chess',
    address: (piece) =>
      onGitHub(
        'DanielSharkov/svelte-chess',
        'b77f7ffca15771cf823ba26b85fc2d6498cf9404',
        `public/chesspieces/${wordsFor(piece).reverse().join('-')}.svg`,
      ),
    unknown: true,
  },
  {
    name: 'gnome-chess',
    address: (piece) =>
      onGitHub(
        'GNOME/gnome-chess',
        '0d14f8a6f00f85fac90cb435e52bc7945cf563c5',
        `data/pieces/fancy/${capitalised(...wordsFor(piece))}.svg`,
      ),
    unknown: true,
  },
];
