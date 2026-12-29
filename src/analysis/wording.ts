import type { Chess } from 'chessops/chess';
import type { Color, Piece, Square } from 'chessops/types';
import { opposite, squareFile, squareRank } from 'chessops/util';
import { chance, forSide } from '../engine/chance';
import type { Score } from '../engine/engine';
import type analysis from '../i18n/en/analysis';
import type picture from '../i18n/en/picture';
import type setup from '../i18n/en/setup';
import type names from '../i18n/en/why';
import { withPieces } from '../why/sentence';
import type { Flaw } from './flaw';

type Texts = typeof analysis;

/** From so many winning chances of a hundred on, a side is slightly better, better, or winning. */
const SLIGHTLY_BETTER = 55;
const BETTER = 65;
export const WINNING = 75;

export type Lead = 'equal' | 'slightlyBetter' | 'better' | 'winning';

/** How clearly the side with these winning chances is ahead. The other one must not have more. */
export function leadFor(chances: number): Lead {
  if (chances >= WINNING) return 'winning';
  if (chances >= BETTER) return 'better';
  return chances >= SLIGHTLY_BETTER ? 'slightlyBetter' : 'equal';
}

/** Who is better, and by how much. The score is for the side to move. */
export function whoIsBetter(score: Score, turn: Color, t: Texts): string {
  const side = t[favours(score, turn)];
  if ('mate' in score) {
    const moves = Math.abs(score.mate);
    const words = moves === 1 ? t.matesNext : t.mates.replace('{n}', `${moves}`);
    return words.replace('{side}', side);
  }
  const words = t[leadFor(Math.max(chance(score), 100 - chance(score)))];
  return `${words.replace('{side}', side)} (${asNumber(score, turn, t)})`;
}

/**
 * How much better a side is, in pawns, or in how many moves it gives mate. It is above zero for
 * White and below for Black, as in every chess book.
 */
export function asNumber(score: Score, turn: Color, t: Texts): string {
  const sign = favours(score, turn) === 'white' ? '+' : '−';
  if ('mate' in score) return `${sign}M${Math.abs(score.mate)}`;
  const tenths = Math.round(Math.abs(score.cp) / 10);
  const pawns = (tenths / 10).toFixed(1).replace('.', t.decimalPoint);
  return tenths === 0 ? pawns : sign + pawns;
}

/** Why a position cannot come up in a game, in one sentence. */
export const whatIsWrong = ({ kind, side }: Flaw, t: typeof setup, sides: Texts): string =>
  side ? t[kind].replace('{side}', sides[side]) : t[kind];

/** That a side can still castle with this rook, which stands where it began. */
export function canStillCastle(rook: Square, t: typeof setup, sides: Texts): string {
  const words = squareFile(rook) === 0 ? t.castlesLong : t.castlesShort;
  return words.replace('{side}', squareRank(rook) === 0 ? sides.white : sides.black);
}

/** Asks whether this piece stands on a square, or none, because a picture does not say enough. */
export function whatStandsThere(
  piece: Piece | undefined,
  t: typeof picture,
  pieces: typeof names,
): string {
  if (!piece) return t.nothing;
  return withPieces(piece.color === 'white' ? t.whitePiece : t.blackPiece, [piece.role], pieces);
}

/** How the game has ended, if it has. The app sees that for itself. */
export function ending(position: Chess): 'checkmate' | 'stalemate' | 'tooFewPieces' | undefined {
  if (position.isCheckmate()) return 'checkmate';
  if (position.isStalemate()) return 'stalemate';
  return position.isInsufficientMaterial() ? 'tooFewPieces' : undefined;
}

/** The winning chances of White, from 0 to 100. The score is for the side to move. */
export function whiteChances(position: Chess, score?: Score): number {
  const outcome = position.outcome();
  if (outcome?.winner) return outcome.winner === 'white' ? 100 : 0;
  if (outcome || !score) return 50;
  return forSide(position.turn, chance(score));
}

function favours(score: Score, turn: Color): Color {
  const isGood = ('mate' in score ? score.mate : score.cp) > 0;
  return isGood ? turn : opposite(turn);
}
