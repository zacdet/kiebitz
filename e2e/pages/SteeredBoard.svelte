<script lang="ts">
  // For tests only. The pages of the app will steer the board like this: everything on them comes
  // out of one state, which is replaced as a whole with every change.
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import { tick } from 'svelte';
  import Board from '../../src/board/Board.svelte';
  import { Line } from '../../src/board/line';
  import type { Program } from './program';

  const fen = new URLSearchParams(location.search).get('fen')!;

  let page = $state.raw<(Program & { line: Line }) | undefined>({
    line: Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap()),
    width: 400,
    orientation: 'white',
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
    switch (page?.answer) {
      case 'play':
        page = { ...page, line: page.line.play(move) };
        break;
      case 'refuse':
        steer({ marks: [{ kind: 'wrong', square: move.to }] });
        break;
      case 'leave':
        leave();
        break;
      case 'leave later':
        void tick().then(leave);
    }
  }
</script>

{#if page}
  {#if page.notice}<p>Something pushes the board down.</p>{/if}
  <div style:width="{page.width}px">
    <Board
      position={page.line.position}
      lastMove={page.line.lastMove}
      orientation={page.orientation}
      canMove={page.canMove}
      marks={page.marks}
      {onmove}
    />
  </div>
{/if}

<style>
  p {
    height: 5rem;
    margin: 0;
  }
</style>
