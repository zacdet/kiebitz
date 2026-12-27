import type en from '../i18n/en/why';
import type { Motif } from './motifs';
import type { Reason } from './reason';

/** What a motif or a reason looks like in words. */
export function sentence(
  { says, pieces, moves }: Pick<Motif | Reason, 'says' | 'pieces'> & { moves?: number },
  t: typeof en,
): string {
  const text = t[says].replace('{moves}', `${moves}`);
  return text.replace(/\{(\d)(?::(\w*)\|(\w*))?\}/g, (_, place, ending, forQueens) => {
    const piece = pieces[place - 1]!;
    if (ending === undefined) return t[piece];
    return piece === 'queen' ? forQueens : ending;
  });
}
