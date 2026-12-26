<script lang="ts">
  import { Chess } from 'chessops/chess';
  import Board from './board/Board.svelte';
</script>

<h1>Freibauer</h1>
<main>
  <Board position={Chess.default()} />
</main>

<style>
  main {
    max-width: 40rem;
  }
</style>
