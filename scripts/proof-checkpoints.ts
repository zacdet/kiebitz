/** Belongs to every test file, and passes on which checkpoints of scripts/proof.ts it has got to. */
import { afterAll } from 'vitest';

declare global {
  var checkpoints: Set<number> | undefined;
}

declare module 'vitest' {
  interface TaskMeta {
    reached?: number[];
  }
}

// Vitest insists on the brackets.
afterAll(({}, { file }) => {
  file.meta.reached = [...(globalThis.checkpoints ?? [])];
});
