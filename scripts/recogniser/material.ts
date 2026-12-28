/**
 * What the recogniser learns from, apart from the sets of chess pieces: all of it is free, and each
 * path begins with the package on npm that has it.
 */

/** Many websites have such icons for pieces, and colour them as they like. */
export const iconSets: { name: string; icon: (role: string) => string }[] = [
  {
    name: 'font-awesome',
    icon: (role) => `@fortawesome/fontawesome-free@6.7.2/svgs/solid/chess-${role}.svg`,
  },
  { name: 'material-design', icon: (role) => `@mdi/svg@7.4.47/svg/chess-${role}.svg` },
  {
    name: 'material-symbols',
    icon: (role) => `@material-symbols/svg-400@0.51.0/outlined/chess_${role}-fill.svg`,
  },
  { name: 'tabler', icon: (role) => tabler('filled', role) },
  { name: 'tabler-lines', icon: (role) => tabler('outline', role) },
];

/** There, a pawn stands for all of chess. */
const tabler = (style: string, role: string) =>
  `@tabler/icons@3.31.0/icons/${style}/chess${role === 'pawn' ? '' : `-${role}`}.svg`;

/** Others take the chess symbols of a font. */
export const symbolFonts = [
  {
    name: 'noto',
    file: '@fontsource/noto-sans-symbols-2@5.2.5/files/noto-sans-symbols-2-symbols-400-normal.woff2',
  },
  { name: 'dejavu', file: 'dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf' },
];

/** The signs along the edge of a board come in all kinds of fonts. */
export const signFonts = [
  ...['open-sans', 'roboto', 'lato', 'montserrat', 'inter', 'source-sans-3', 'pt-sans'],
  ...['noto-sans', 'arimo', 'merriweather', 'pt-serif'],
].flatMap((font) =>
  [400, 700].map(
    (weight) => `@fontsource/${font}@5.2.5/files/${font}-latin-${weight}-normal.woff2`,
  ),
);
