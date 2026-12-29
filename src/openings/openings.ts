import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import type { SquareSet } from 'chessops/squareSet';
import type { NormalMove } from 'chessops/types';
import type { Language } from '../i18n/language.svelte';

/** What `content/openings/openings.json` holds. */
export interface OpeningsFile {
  /** Where all of it comes from. */
  sources: { name: string; url: string; license: string }[];
  /** The names of positions, by what `keyOf` says about them. */
  names: Record<string, string>;
  /** What parts of the names are called in other languages, by the name up to the end of the part. */
  translations: Partial<Record<Language, Record<string, string>>>;
}

/** What a game has begun with. Both names are in English, `translate` has them in other languages. */
export interface Opening {
  /** Its name with all of its variations */
  name: string;
  /** Its name without them */
  family: string;
  /** Where it has become this one for good, whatever its variation */
  since: {
    /** As `keyOf` writes it */
    position: string;
    /** The move that has led there */
    move?: NormalMove;
  };
}

/** A game at one point of it. */
interface Step {
  position: Chess;
  lastMove?: NormalMove;
}

/** The names of openings. A position has one, and by which moves a game gets there does not matter. */
export class Openings {
  /** Which squares are occupied wherever a position has a name. */
  private readonly occupied: ReadonlySet<string>;

  constructor(private readonly file: OpeningsFile) {
    this.occupied = new Set(Object.keys(file.names).map(occupiedIn));
  }

  /** The opening of a game, from all of its positions: the last one that has a name decides. */
  of(game: Iterable<Step>): Opening | undefined {
    let opening: Opening | undefined;
    for (const { position, lastMove } of game) {
      // That rules out most of them. For 500 games, the keys of all would take another 80 MB.
      if (!this.occupied.has(asText(position.board.occupied))) continue;
      const key = keyOf(position);
      const name = this.file.names[key];
      if (!name) continue;
      const family = familyOf(name);
      const isSame = opening?.family === family;
      opening = {
        name,
        family,
        since: isSame ? opening!.since : { position: key, move: lastMove },
      };
    }
    return opening;
  }

  /** What a name is called in this language. Whatever has no other name keeps the English one. */
  translate(name: string, language: Language): string {
    const known = this.file.translations[language];
    const words = name.split(links);
    return words.map((word, i) => known?.[words.slice(0, i + 1).join('')] ?? word).join('');
  }
}

/** What stands between the parts of a name. */
const links = /(: |, )/;

/**
 * What a name belongs to: where the pieces stand, whose turn it is, who can still castle, and
 * whether a pawn can be taken in passing. By which moves the game has got there makes no difference.
 */
export const keyOf = (position: Chess): string => makeFen(position.toSetup(), { epd: true });

/**
 * Which squares are occupied in the position with this key, which begins at a8 and ends at h1. It
 * counts in the two halves of a `SquareSet`, because a new one for every piece would take another 5 MB.
 */
function occupiedIn(key: string): string {
  let [lo, hi, i] = [0, 0, 0];
  for (const sign of key.slice(0, key.indexOf(' ')).replaceAll('/', '')) {
    if (Number(sign)) i += Number(sign);
    else {
      const square = i++ ^ 56;
      if (square < 32) lo |= 1 << square;
      else hi |= 1 << (square - 32);
    }
  }
  return asText({ lo, hi });
}

const asText = ({ lo, hi }: Pick<SquareSet, 'lo' | 'hi'>): string => `${lo} ${hi}`;

/** A name without the variations: “Sicilian Defense”, and “London System” of “London System, with Bd3”. */
const familyOf = (name: string): string => name.replace(/(: |, with ).*/, '');

/**
 * A name up to the end of each of its parts: “Sicilian Defense” and “Sicilian Defense: Najdorf
 * Variation”.
 */
export function partsOf(name: string): string[] {
  const words = name.split(links);
  return words.flatMap((_, i) => (i % 2 ? [] : words.slice(0, i + 1).join('')));
}
