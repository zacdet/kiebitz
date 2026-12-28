import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { SharedEngine } from '../src/engine/engine';
import { Stockfish } from '../src/engine/stockfish';
import { file } from './engine-file';

/** So many items are worked on side by side, each with an engine of its own. */
export const ENGINES = 2;

/**
 * Does something with every item, and with the engine that is in the app. The results come in the
 * order of the items.
 */
export async function withStockfish<Item, Result>(
  items: Item[],
  run: (item: Item, engine: SharedEngine) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  const waiting = [...items.entries()];
  await Promise.all(
    Array.from({ length: ENGINES }, async () => {
      const { engine, close } = start();
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [index, item] = next;
        results[index] = await run(item, engine);
      }
      close();
    }),
  );
  return results;
}

/** An engine outside the browser. If it breaks down, the next search starts it anew. */
function start(): { engine: SharedEngine; close: () => void } {
  let close = () => {};
  const engine = new Stockfish((onoutput, onfailure) => {
    const program = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] });
    createInterface(program.stdout).on('line', onoutput);
    program.on('exit', onfailure);
    close = () => void program.kill();
    return { send: (command) => void program.stdin.write(`${command}\n`), close };
  });
  return { engine, close: () => close() };
}
