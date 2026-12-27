/** Draws a lot: a number from 0 up to 1 that looks random, but is always the same for a text. */
export function lot(text: string): number {
  // FNV-1a, http://www.isthe.com/chongo/tech/comp/fnv/. It is made for bytes, and in ids every
  // character is one. Encoding the text first would take several times as long.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  // Texts that differ only at the end are still close together. This is how MurmurHash3 ends.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}
