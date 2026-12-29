import { INITIAL_FEN } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { expect, test } from 'vitest';
import type { End } from '../game/entry';
import { begin, kept } from '../game/game.test-support';
import { summarize } from '../game/summary';
import { openings, play } from '../openings/openings.test-support';
import { addressOf, openingAt, ownOpenings, type OwnOpening } from './own-openings';

/** How a game went for the player, and what is known about it. */
interface Played {
  player: Color;
  /** The way people write them down */
  moves: string;
  end?: End['by'] | 'won' | 'lost';
  chances?: number;
  start?: string;
}

const endOf = ({ player, end }: Played): End | undefined => {
  const other = player === 'white' ? 'black' : 'white';
  if (end === 'won') return { kind: 'end', by: 'checkmate', winner: player };
  if (end === 'lost') return { kind: 'end', by: 'resignation', winner: other };
  return end && { kind: 'end', by: end };
};

/** What the profile says about these games, of which the first one was the first. */
function from(...games: Played[]): Record<Color, OwnOpening[]> {
  const entries = games.flatMap((game, i) => {
    const { beginning } = begin(game.player, { start: game.start ?? INITIAL_FEN });
    const end = endOf(game);
    return kept(`${i}`, [beginning, ...(end ? [end] : [])], 10_000 * i);
  });
  return ownOpenings(summarize(entries), (id) => {
    const { moves, chances } = games[Number(id)]!;
    return { opening: openings.of(play(moves).steps())!, chances };
  });
}

const italian = 'e4 e5 Nf3 Nc6 Bc4';
const sicilian = 'e4 c5';

const short = ({ family, games, won, drawn, lost, abandoned }: OwnOpening) => ({
  family,
  games: games.map(({ id }) => id),
  results: [won, drawn, lost, abandoned],
});

test('every opening of a player has its games and what has come of them', () => {
  const { white, black } = from(
    { player: 'white', moves: `${italian} Bc5`, end: 'won' },
    { player: 'white', moves: 'd4 d5 c4 e6', end: 'lost' },
    { player: 'black', moves: `${sicilian} Nf3 d6`, end: 'lost' },
    { player: 'white', moves: `${italian} Nf6 Ng5`, end: 'repetition' },
    { player: 'white', moves: `${italian} Be7`, end: 'won' },
    { player: 'black', moves: `${italian} Nf6`, end: 'stalemate' },
    { player: 'white', moves: italian, end: 'abandoned' },
    { player: 'white', moves: `${italian} h6`, end: 'lost' },
  );
  expect(white.map(short)).toEqual([
    // The variations of an opening belong together, and the latest game comes first.
    { family: 'Italian Game', games: ['7', '6', '4', '3', '0'], results: [2, 1, 1, 1] },
    { family: "Queen's Gambit Declined", games: ['1'], results: [0, 0, 1, 0] },
  ]);
  // It is another matter with the other side.
  expect(black.map(short)).toEqual([
    { family: 'Italian Game', games: ['5'], results: [0, 1, 0, 0] },
    { family: 'Sicilian Defense', games: ['2'], results: [0, 0, 1, 0] },
  ]);
});

test('the most frequent opening comes first, and of those with as many games the latest', () => {
  const { white } = from(
    { player: 'white', moves: 'c4', end: 'won' },
    { player: 'white', moves: 'c4', end: 'won' },
    { player: 'white', moves: 'b4', end: 'won' },
    { player: 'white', moves: 'e4 e5 f4 exf4', end: 'won' },
  );
  expect(white.map(({ family }) => family)).toEqual([
    'English Opening',
    "King's Gambit Accepted",
    'Polish Opening',
  ]);
});

test('only games that are over count, and only those from the usual position', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2';
  const { white, black } = from(
    { player: 'black', moves: sicilian, end: 'won' },
    { player: 'black', moves: sicilian },
    { player: 'white', moves: sicilian },
    // Somebody has set up this position, although nothing about it is different.
    { player: 'black', moves: sicilian, end: 'won', start },
  );
  expect(white).toEqual([]);
  expect(black.map(short)).toEqual([
    { family: 'Sicilian Defense', games: ['0'], results: [1, 0, 0, 0] },
  ]);
});

test('how the player stood after it is the average of those games where that is known', () => {
  const { white, black } = from(
    { player: 'white', moves: italian, end: 'won', chances: 61.5 },
    { player: 'white', moves: `${italian} Bc5`, end: 'won' },
    { player: 'white', moves: `${italian} Nf6`, end: 'lost', chances: 40 },
    { player: 'white', moves: italian, end: 'abandoned', chances: 0 },
    { player: 'black', moves: sicilian, end: 'won' },
  );
  expect(white).toHaveLength(1);
  expect(white[0]!.games).toHaveLength(4);
  expect(white[0]!.afterwards).toEqual({ chances: 101.5 / 3, games: 3 });
  expect(black[0]!.afterwards).toBeUndefined();
});

test('it knows where most of the games have become this opening for good', () => {
  const { black } = from(
    { player: 'black', moves: `${sicilian} Nf3`, end: 'won' },
    { player: 'black', moves: `${sicilian} Nc3`, end: 'won' },
    { player: 'black', moves: 'e4 c5 c4 e5', end: 'won' },
    { player: 'black', moves: 'Nf3 c5 e4 d6', end: 'won' },
  );
  const [{ family, since }] = black as [OwnOpening];
  expect(family).toBe('Sicilian Defense');
  expect(since.position).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -');
  expect(makeUci(since.move!)).toBe('c7c5');
});

test('if there are as many games with each, it is the position of the latest one', () => {
  const { black } = from(
    { player: 'black', moves: `${sicilian} Nf3`, end: 'won' },
    { player: 'black', moves: 'Nf3 c5 e4 d6', end: 'won' },
  );
  const [{ since }] = black as [OwnOpening];
  expect(since.position).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -');
  expect(makeUci(since.move!)).toBe('e2e4');
});

test('every opening has a page of its own for each side', () => {
  const own = from(
    { player: 'white', moves: 'd4 d5 c4 e6', end: 'won' },
    { player: 'white', moves: 'Nf3 d5 c4', end: 'won' },
    { player: 'black', moves: 'd4 d5 c4 e6', end: 'won' },
  );
  const addresses = [...own.white, ...own.black].map((opening, i) =>
    addressOf(i < 2 ? 'white' : 'black', opening),
  );
  expect(addresses).toEqual([
    '#profile/white/R%C3%A9ti%20Opening',
    // Whoever copies an address gets the apostrophe like this from some browsers.
    '#profile/white/Queen%27s%20Gambit%20Declined',
    '#profile/black/Queen%27s%20Gambit%20Declined',
  ]);
  for (const [i, address] of addresses.entries()) {
    // The way a browser hands it on
    const { hash } = new URL(address, 'https://example.org');
    const { side, opening } = openingAt(hash.slice('#profile/'.length), own)!;
    expect(addressOf(side, opening), `${i}`).toBe(address);
  }
  expect(openingAt('white/Sicilian%20Defense', own)).toBeUndefined();
  expect(openingAt('nonsense', own)).toBeUndefined();
});
