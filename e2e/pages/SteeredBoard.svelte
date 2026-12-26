<script lang="ts">
  // For tests only. The pages of the app will steer the board like this: everything on them comes
  // out of one state, which is replaced as a whole with every change.
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import Board from '../../src/board/Board.svelte';
  import { Line } from '../../src/board/line';
  import type { Program } from './program';

  const fen = new URLSearchParams(location.search).get('fen')!;

  let page = $state.raw<(Program & { line: Line }) | undefined>({
    line: Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap()),
    canMove: true,
    marks: [],
    notice: false,
    answer: 'play',
  });

  const steer = (changes: Partial<Program>) => (page = page && { ...page, ...changes });
  const leave = () => (page = undefined);

  // This is what the tests call.
  Object.assign(window, { steer, leave });

  function onmove(move: NormalMove) {
    if (!page) return;
    if (page.answer === 'play') page = { ...page, line: page.line.play(move) };
    if (page.answer === 'refuse') steer({ marks: [{ kind: 'wrong', square: move.to }] });
    if (page.answer === 'leave') leave();
  }
</script>

{#if page}
  {#if page.notice}<p>Something pushes the board down.</p>{/if}
  <Board
    position={page.line.position}
    lastMove={page.line.lastMove}
    canMove={page.canMove}
    marks={page.marks}
    {onmove}
  />
{/if}

<style>
  p {
    height: 5rem;
    margin: 0;
  }
</style>
