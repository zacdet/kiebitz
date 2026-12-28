import type { Role } from 'chessops/types';
import type en from '../i18n/en/why';
import type { Motif } from './motifs';
import type { NoReason, Reason } from './reason';

/** What a motif or a reason looks like in words, also if the reason is not certain. */
export function sentence(
  about: (Pick<Motif | Reason, 'says' | 'pieces'> & { moves?: number }) | NoReason,
  t: typeof en,
): string {
  if (typeof about === 'string') return t[about];
  const { says, pieces, moves } = about;
  return withPieces(t[says].replace('{moves}', `${moves}`), pieces, t);
}

/** Puts the names of these pieces into a text, and the endings that they need. */
export function withPieces(text: string, pieces: Role[], t: typeof en): string {
  return text.replace(/\{(\d)(?::(\w*)\|(\w*))?\}/g, (_, place, ending, forQueens) => {
    const piece = pieces[place - 1]!;
    if (ending === undefined) return t[piece];
    return piece === 'queen' ? forQueens : ending;
  });
}
