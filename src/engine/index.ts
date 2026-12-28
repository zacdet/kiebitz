import script from 'stockfish/bin/stockfish-19-lite-single.js?url';
import wasm from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import { Stockfish } from './stockfish';

/**
 * The one engine of the app. It is loaded and started with the first search. What nobody waits for
 * belongs into `engine.inBackground`.
 */
export const engine = new Stockfish((onoutput, onfailure) => {
  // It loads the rest of itself from the address behind the `#`.
  const rest = new URL(wasm, location.href).href;
  const worker = new Worker(`${script}#${encodeURIComponent(rest)}`);
  worker.addEventListener('message', ({ data }) => onoutput(data));
  worker.addEventListener('error', (event) => {
    // The app does without it. So there is nothing to report.
    event.preventDefault();
    onfailure();
  });
  return { send: (command) => worker.postMessage(command), close: () => worker.terminate() };
});
