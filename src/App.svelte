<script lang="ts">
  import type { Color } from 'chessops/types';
  import Board from './board/Board.svelte';
  import Controls from './board/Controls.svelte';
  import { Line } from './board/line';

  let line = $state.raw(Line.fromStart());
  let orientation = $state<Color>('white');
</script>

<h1>Freibauer</h1>
<main>
  <Board
    position={line.position}
    lastMove={line.lastMove}
    {orientation}
    onmove={(move) => (line = line.play(move))}
  />
  <Controls bind:line bind:orientation />
</main>

<style>
  main {
    max-width: 40rem;
  }
</style>
