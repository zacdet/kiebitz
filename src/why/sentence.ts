import type en from '../i18n/en/why';
import type { Motif } from './motifs';
import type { Reason } from './reason';

/** What a motif or a reason looks like in words, also if the reason is not certain. */
export function sentence(
  about: (Pick<Motif | Reason, 'says' | 'pieces'> & { moves?: number }) | 'unsure',
  t: typeof en,
): string {
  if (about === 'unsure') return t.unsure;
  const { says, pieces, moves } = about;
  const text = t[says].replace('{moves}', `${moves}`);
  return text.replace(/\{(\d)(?::(\w*)\|(\w*))?\}/g, (_, place, ending, forQueens) => {
    const piece = pieces[place - 1]!;
    if (ending === undefined) return t[piece];
    return piece === 'queen' ? forQueens : ending;
  });
}
