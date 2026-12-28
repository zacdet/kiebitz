import type { Result } from './result';

type Dated = Pick<Result, 'id' | 'time'>;

/**
 * Puts results or the entries of a game into the order in which they happened. Two windows may have
 * recorded something at the same moment, and then every device still comes to the same order.
 */
export const inOrder = (a: Dated, b: Dated): number => a.time - b.time || (a.id < b.id ? -1 : 1);
