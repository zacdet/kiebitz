import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import type { Engine } from '../src/engine/engine';
import { Stockfish } from '../src/engine/stockfish';

const file = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js');

/**
 * Does something with every item, in the same order as the items, and with the engine that is in
 * the app. As many of them as asked for run side by side, and all of them end with the last item.
 */
export async function withStockfish<Item, Result>(
  items: Item[],
  run: (item: Item, engine: Engine) => Promise<Result>,
  engines = 2,
): Promise<Result[]> {
  const results: Result[] = [];
  const waiting = [...items.entries()];
  await Promise.all(
    Array.from({ length: engines }, async () => {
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

function start() {
  const program = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] });
  const engine = new Stockfish((online, onfailure) => {
    createInterface(program.stdout).on('line', online);
    program.on('exit', onfailure);
    return {
      send: (command) => void program.stdin.write(`${command}\n`),
      close: () => void program.kill(),
    };
  });
  return { engine, close: () => program.kill() };
}
