// A page for tests only. Exercises will steer the board like this: they decide when the player may
// move and what is marked.
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { mount } from 'svelte';
import Board from '../../src/board/Board.svelte';
import { Line } from '../../src/board/line';
import type { Mark } from '../../src/board/marks';

const fen = new URLSearchParams(location.search).get('fen')!;
let line = $state.raw(Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap()));
const program = $state({ canMove: true, marks: [] as Mark[] });

// This is what the tests change.
Object.assign(window, { program });

mount(Board, {
  target: document.getElementById('app')!,
  props: {
    get position() {
      return line.position;
    },
    get lastMove() {
      return line.lastMove;
    },
    get canMove() {
      return program.canMove;
    },
    get marks() {
      return program.marks;
    },
    onmove: (move) => (line = line.play(move)),
  },
});
