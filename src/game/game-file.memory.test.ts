import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import { GameFile } from './game-file';
import { inFile } from './pgn.test-support';

test('whatever a list has at hand of a game, the text of that game is gone', async () => {
  setFlagsFromString('--expose-gc');
  const clearAway = runInNewContext('gc') as () => void;
  /** How many characters are in memory, more or less */
  const inUse = () => {
    clearAway();
    return process.memoryUsage().heapUsed;
  };
  const tags = { White: 'SomebodyWithALongName', Site: 'https://lichess.org/madeup01' };
  const game = inFile(tags, `{ ${'long '.repeat(200_000)}} 1. e4 1-0`);
  const file = await GameFile.open(new Blob(Array<string>(20).fill(game)), async () => {});
  const before = inUse();
  for (let i = 0; i < 20; i++) await file.look(i, new AbortController().signal);
  expect(file.seen(19)?.source).toEqual({ white: tags.White, site: tags.Site });
  // Together, their texts have twenty million characters.
  expect(inUse() - before).toBeLessThan(2_000_000);
});
