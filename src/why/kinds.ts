import { ROLES } from 'chessops/types';
import { canShow, type Mark } from '../board/marks';
import sentences from '../i18n/en/why';
import type { Reason } from './reason';

/**
 * The kinds of reasons that the app names at puzzles and in games. Each of them has passed a test
 * there: of 60 sentences that were drawn by chance, at least 54 were right. CONTRIBUTING.md says how
 * to repeat it. In games, a piece that was not taken back came up less than 60 times among 5,000
 * blunders.
 */
const kinds: Record<'puzzles' | 'games', Reason['kind'][]> = {
  puzzles: ['mateThreatened', 'threatened', 'newSquare', 'mate', 'takingBack', 'winning'],
  games: ['mateThreatened', 'threatened', 'newSquare', 'mate', 'winning'],
};

/** The reason, if the app names that kind there. */
export const named = <T extends Reason>(where: keyof typeof kinds, reason?: T): T | undefined =>
  reason && kinds[where].includes(reason.kind) ? reason : undefined;

/**
 * The same for a reason that has been kept with a game. It can come from a newer version of the app,
 * which knows more of them, and more kinds of marks, or from a damaged file. Whatever this one has no
 * words for is no reason here, and what it cannot draw is left out.
 */
export function namedInGame<T extends Reason>(reason?: T): T | undefined {
  if (!reason || !hasWords(reason)) return undefined;
  const known = 'marks' in reason ? { ...reason, marks: drawable(reason.marks) } : reason;
  return named('games', known);
}

/** Whether there is a sentence for it, and everything that belongs into its gaps. */
function hasWords(reason: Reason): boolean {
  const { says, pieces } = reason;
  if (!Object.hasOwn(sentences, says) || !Array.isArray(pieces)) return false;
  if (!pieces.every((piece) => ROLES.includes(piece))) return false;
  const sentence = sentences[says];
  // The gaps for its pieces are numbered from 1 on.
  if (sentence.includes(`{${pieces.length + 1}`)) return false;
  return !sentence.includes('{moves}') || ('moves' in reason && reason.moves !== undefined);
}

const drawable = (marks: Mark[]): Mark[] => (Array.isArray(marks) ? marks.filter(canShow) : []);
