import type en from '../en/board';
import type { SameTexts } from '../language.svelte';

export default {
  first: 'Zum Anfang',
  back: 'Zurück',
  forward: 'Vor',
  last: 'Zum Ende',
  flip: 'Brett drehen',
  promote: 'Figur wählen',
  queen: 'Dame',
  knight: 'Springer',
  rook: 'Turm',
  bishop: 'Läufer',
  cancel: 'Abbrechen',
  whiteToMove: 'Weiß am Zug',
  blackToMove: 'Schwarz am Zug',
  checkmate: 'Schachmatt',
  stalemate: 'Patt',
} satisfies SameTexts<typeof en>;
