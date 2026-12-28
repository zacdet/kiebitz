import { test } from 'vitest';
import { readsWell } from './screenshots.checks';

// These were drawn when nothing changed any more, many of them with pieces that the recogniser has
// never seen. Whoever changes it because of one of them has to draw another half.
test('reads the pictures that nobody had tried before', () => readsWell('second'), 300_000);
