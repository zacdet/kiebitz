import type { WrittenFinding } from '../why/cases.test-support';

/** A position whose analysis is known, as in `cases.json`. */
export interface Case {
  fen: string;
  /** The best moves that the engine finds in the end. `pnpm analysis:cases` asks again. */
  found: WrittenFinding[];
  /** The same if it looks at ten times as many positions. */
  longer: WrittenFinding[];
}
