<script lang="ts">
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { Chess } from 'chessops/chess';
  import { makeBoardFen } from 'chessops/fen';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.brown.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';

  let { position }: { position: Chess } = $props();

  let ground: Api;

  $effect(() => {
    ground.set({ fen: makeBoardFen(position.board) });
  });

  function mount(element: HTMLElement) {
    ground = Chessground(element);
    return () => ground.destroy();
  }
</script>

<div class="board" {@attach mount}></div>

<style>
  .board {
    aspect-ratio: 1;
  }
</style>
