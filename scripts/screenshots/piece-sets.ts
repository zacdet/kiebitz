/**
 * The chess pieces that the recogniser of screenshots has learned from, and those in the pictures
 * that test it. All of them are free, also for commercial use. Every address names one commit, so
 * the same pieces come back years later.
 */
export interface PieceSet {
  name: string;
  /** Where the picture of a piece lies. */
  address: (piece: PieceName) => string;
  /**
   * The half of the pictures for which it was new: until then, the recogniser had never seen it,
   * neither while it learned nor while its limits were set. Only such sets tell how it copes with a
   * program nobody has thought of. Those of the first half teach it by now, the others never do.
   */
  newTo?: 'first' | 'second';
  /** The recogniser knows it, but only since the first half was drawn. So it is not on any of those. */
  isLater?: true;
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

const capitalised = (word: string) => word[0]!.toUpperCase() + word.slice(1);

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
  isLater: true,
  address: (piece) =>
    onGitHub(
      'maxqua72/mtc-pieces',
      '0e94ea48db99012a4055a7c34b268e82d9df47aa',
      `svg/${name}/${piece}.svg`,
    ),
});

const fromGnome = (name: string, folder: string): PieceSet => ({
  name,
  address: (piece) => {
    const [side, role] = wordsFor(piece);
    return onGitHub(
      'GNOME/gnome-chess',
      '0d14f8a6f00f85fac90cb435e52bc7945cf563c5',
      `data/pieces/${folder}/${side}${capitalised(role)}.svg`,
    );
  },
});

export const pieceSets: PieceSet[] = [
  ...['cburnett', 'merida', 'celtic', 'fantasy', 'spatial', 'firi', 'kiwen-suwi'].map(fromLichess),
  ...['letter', 'mpchess', 'pirouetti', 'pixel', 'rhosgfx'].map(fromLichess),
  ...['kosal', 'totoy', 'papercut', 'chessnut'].map((name): PieceSet => {
    return { ...fromLichess(name), newTo: 'first' };
  }),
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
    isLater: true,
  },
  { ...fromGnome('gnome-chess', 'fancy'), isLater: true },
  { ...fromGnome('gnome-chess-simple', 'simple'), newTo: 'second' },
  {
    name: 'xboard',
    address: (piece) =>
      onGitHub(
        'arunpersaud/xboard',
        'e5085376feb6a3d46a1acbc597abb5cd299acece',
        `svg/${wordsFor(piece).map(capitalised).join('')}.svg`,
      ),
    newTo: 'second',
  },
  {
    name: 'chess-and-chains',
    address: (piece) =>
      onGitHub(
        'n05a-design/chess-and-chains',
        '1c369793ff9fff2b4cd2dc5f434170e6101cbb43',
        `src/chess_and_chains/ui/piece_assets/${piece}.svg`,
      ),
    newTo: 'second',
  },
];
