import { ROLES } from 'chessops/types';
import { canShow, type Mark } from '../board/marks';
import sentences from '../i18n/en/why';
import type { WhyBlunder } from './game';
import { isMissed, type Reason } from './reason';

/**
 * The kinds of reasons that the app names at puzzles and in games. Each of them has passed a test
 * there: of 60 sentences that were drawn by chance, at least 54 were right. A trapped piece is too
 * rare for that, so it was tested among the motifs, and 9 of 10 had to be right by themselves.
 * CONTRIBUTING.md says how to repeat it.
 *
 * Where a game has stopped and has kept no reason, the app looks for one later. But maybe an older
 * version has looked already and was not sure, and then that stays so. So only the kinds that halts
 * have always named count there, and a new one never goes into that list.
 */
const kinds: Record<'puzzles' | 'games' | 'haltsWithoutReason', Reason['kind'][]> = {
  puzzles: ['mateThreatened', 'threatened', 'newSquare', 'mate', 'takingBack', 'winning'],
  games: [
    'mateThreatened',
    'threatened',
    'newSquare',
    'theirMotif',
    'trapped',
    'mate',
    'takingBack',
    'winning',
  ],
  haltsWithoutReason: ['mateThreatened', 'threatened', 'newSquare', 'mate', 'winning'],
};

/** The reason, if the app names that kind there. */
export const named = <T extends Reason>(where: keyof typeof kinds, reason?: T): T | undefined =>
  reason && kinds[where].includes(reason.kind) ? reason : undefined;

/**
 * Why a blunder was wrong, as it has been kept with the game. Nothing, if it says nothing about that:
 * no reason was certain, or the game has gone on before anybody has found out. But if there is a
 * reason that this version does not name, that stands. Then nothing is certain, and nobody looks for
 * another one.
 */
export function keptWhy({ lost, missed }: WhyBlunder): WhyBlunder | undefined {
  return lost || missed ? { lost: namedInGame(lost), missed: namedInGame(missed) } : undefined;
}

/**
 * What has been kept can come from a newer version of the app, which knows more reasons, and more
 * kinds of marks, or from a damaged file. Whatever this one has no words for is no reason here, and
 * what it cannot draw is left out.
 */
function namedInGame<T extends Reason>(reason?: T): T | undefined {
  if (!reason || !hasWords(reason)) return undefined;
  const draws = isMissed(reason) || reason.marks !== undefined;
  const known = draws ? { ...reason, marks: drawable(reason.marks) } : reason;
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

const drawable = (marks?: Mark[]): Mark[] => (Array.isArray(marks) ? marks.filter(canShow) : []);
