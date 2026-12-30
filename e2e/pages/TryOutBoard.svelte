<!-- For tests only: a board on which both sides can move, and nothing else around it. -->
<script lang="ts">
  import type { Color } from 'chessops/types';
  import de from '../../src/i18n/de/board';
  import en from '../../src/i18n/en/board';
  import { texts } from '../../src/i18n/language.svelte';
  import Board from '../../src/board/Board.svelte';
  import Controls from '../../src/board/Controls.svelte';
  import { Line } from '../../src/board/line';

  const t = $derived(texts({ de, en }));

  let line = $state.raw(Line.fromStart());
  let orientation = $state<Color>('white');

  const status = $derived.by(() => {
    if (line.position.isCheckmate()) return t.checkmate;
    if (line.position.isStalemate()) return t.stalemate;
    return line.position.turn === 'white' ? t.whiteToMove : t.blackToMove;
  });
</script>

<main>
  <Board
    position={line.position}
    lastMove={line.lastMove}
    {orientation}
    onmove={(move) => (line = line.play(move))}
  />
  <div class="below">
    <p role="status">{status}</p>
    <Controls bind:line bind:orientation />
  </div>
</main>

<style>
  main {
    --beside: 0px;
    --board: min(100vw - 1rem, 100dvh - 8rem);
    width: var(--board);
    margin: 0.5rem auto;
  }

  /* The text stands next to the buttons, or above them where a word would not fit there. */
  .below {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    margin-top: 0.5rem;
  }

  p {
    flex: 1 1 5rem;
    margin: 0;
  }
</style>
