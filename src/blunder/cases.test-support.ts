import { INITIAL_FEN } from 'chessops/fen';
import type { Line } from '../board/line';
import { readFinding, writeFinding, type WrittenFinding } from '../why/cases.test-support';
import type { Look } from '../why/game';
import { play } from '../why/play.test-support';
import type { Known } from './examine';

/** What a move is an example of. The first of these are blunders, the others are none. */
export const kinds = {
  blunders: [
    // The opponent can force a mate after it.
    'allowsMate',
    // Nobody can move any more, or the same position is there for the third time.
    'stalemate',
    'repeats',
    // A piece is gone at once.
    'losesPiece',
    // No piece is gone, but the opponent has far better chances.
    'worsens',
    // Up to then, the player was winning, or could even give mate.
    'missesWin',
    'endgame',
  ],
  others: [
    // Whoever is winning or losing by far still is after it, even if there is a mate now.
    'decided',
    // It misses a mate, and wins all the same.
    'stillWins',
    'onlyMove',
    'nearlyAsGood',
    // It costs more than that, but not as much as a blunder.
    'justBelow',
    'trade',
    // It makes a draw of what was none better than that.
    'drawnAnyway',
    // It gives something away, and gets enough for it.
    'sacrifice',
  ],
} as const;

/** A move from a real game on Lichess, as in `cases.json`. */
export interface Case {
  /** The id of the game. Nothing in here says who has played it. */
  game: string;
  about: (typeof kinds)['blunders' | 'others'][number];
  /** All moves of the game up to this one, like "e2e4 e7e5". */
  moves: string;
  /** The rating of the player. */
  strength: number;
  /**
   * Whether it is a blunder. Somebody has decided that by hand and by the rules in `check.ts`, after
   * the engine had looked at ten times as many positions as it does in the app.
   */
  isBlunder: boolean;
  /** What the engine finds whenever the app asks it. `pnpm blunder:cases` asks again. */
  looks: { nodes: number; before?: WrittenFinding; after?: WrittenFinding }[];
}

/**
 * A move that costs close to 4 points, as in `good-cases.json`. Those come from the same games as
 * the other cases.
 */
export interface GoodCase extends Pick<Case, 'game' | 'moves' | 'strength'> {
  /**
   * Whether it makes up for a blunder. The points were worked out apart from the app, from what the
   * engine has found.
   */
  isGood: boolean;
  /** What the engine finds at a long look. `pnpm blunder:cases` asks again. */
  look: WrittenLook;
}

interface WrittenLook {
  before: WrittenFinding;
  after: WrittenFinding;
}

export const lineOf = ({ moves }: Pick<Case, 'moves'>): Line => play(INITIAL_FEN, moves).last();

export const readLook = ({ before, after }: WrittenLook): Look => ({
  before: readFinding(before),
  after: readFinding(after),
});

/** For moves after which the game goes on. */
export const writeLook = ({ before, after }: Look): WrittenLook => ({
  before: writeFinding(before),
  after: writeFinding(after!),
});

/** What the engine finds, for `examine`. */
export function knownIn({ looks, moves }: Case): Known {
  const { length } = moves.split(' ');
  return (line, nodes) => {
    const look = looks.find((one) => one.nodes === nodes);
    const found = line.ply === length ? look?.after : look?.before;
    return found && readFinding(found);
  };
}
