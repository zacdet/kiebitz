import { ROLES } from 'chessops/types';
import { canShow } from '../board/marks';
import sentences from '../i18n/en/why';
import type { WhyBlunder } from './game';
import { isMissed, type Reason } from './reason';

/**
 * The kinds of reasons that the app names at puzzles and in games. Each of them has passed a test
 * there: of 60 sentences that were drawn by chance, at least 54 were right. CONTRIBUTING.md says how
 * to repeat it. A trapped piece has not passed, so no list has it, and the app passes over it where
 * the rules find one.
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
    'allowedMate',
    'cover',
    'pawnThreatened',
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
function namedInGame<T extends Reason>(kept?: T): T | undefined {
  const reason = named('games', kept);
  if (!reason || !hasWords(reason)) return undefined;
  const marks = Array.isArray(reason.marks) ? reason.marks.filter(canShow) : [];
  // Next to the reply, the board shows the next move if there is nothing else to draw.
  return { ...reason, marks: marks.length > 0 || isMissed(reason) ? marks : undefined };
}

/** Whether there is a sentence for it, and everything that belongs into its gaps. */
function hasWords(reason: Reason): boolean {
  const { says, pieces } = reason;
  if (!Object.keys(sentences).includes(says) || !Array.isArray(pieces)) return false;
  if (!pieces.every((piece) => ROLES.includes(piece))) return false;
  const sentence = sentences[says];
  // The gaps for its pieces are numbered from 1 on.
  if (sentence.includes(`{${pieces.length + 1}`)) return false;
  return !sentence.includes('{moves}') || ('moves' in reason && reason.moves !== undefined);
}
