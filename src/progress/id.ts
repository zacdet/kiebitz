import { lot } from '../session/lot';

/** A new id that nothing else has. `crypto.randomUUID` does the same, but only on secure pages. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The id that belongs to a text. It is the same on every device, and no other text has it.
 * `crypto.subtle` could do that as well, but only on secure pages.
 */
export function idFrom(text: string): string {
  const lots = [0, 1, 2, 3].map((i) => lot(`${i} ${text}`) * 2 ** 32);
  return lots.map((one) => one.toString(16).padStart(8, '0')).join('');
}
