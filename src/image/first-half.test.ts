import { test } from 'vitest';
import { readsWell } from './screenshots.checks';

// With these pictures, the recogniser was set up. How good it is, the second half says.
test('reads the pictures that were there from the beginning', () => readsWell('first'), 300_000);
