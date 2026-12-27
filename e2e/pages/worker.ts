// A page for tests only. It starts a worker as Stockfish wants it: the part of the address behind the
// `#` says where the rest of the engine is.
import address from './address.ts?worker&url';

new Worker(`${address}#engine.wasm`).onmessage = ({ data }) => (document.body.textContent = data);
