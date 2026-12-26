import type en from '../i18n/en/why';
import type { Motif } from './motifs';

/** What a motif looks like in words. */
export function sentence({ says, pieces }: Pick<Motif, 'says' | 'pieces'>, t: typeof en): string {
  return t[says].replace(/\{(\d)(?::(\w*)\|(\w*))?\}/g, (_, place, ending, forQueens) => {
    const piece = pieces[place - 1]!;
    if (ending === undefined) return t[piece];
    return piece === 'queen' ? forQueens : ending;
  });
}
