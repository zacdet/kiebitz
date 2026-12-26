<script lang="ts">
  import type { Color } from 'chessops/types';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';
  import Board from './Board.svelte';
  import Controls from './Controls.svelte';
  import { Line } from './line';

  const t = $derived(texts({ de, en }));

  let line = $state.raw(Line.fromStart());
  let orientation = $state<Color>('white');

  const status = $derived.by(() => {
    if (line.position.isCheckmate()) return t.checkmate;
    if (line.position.isStalemate()) return t.stalemate;
    return line.position.turn === 'white' ? t.whiteToMove : t.blackToMove;
  });
</script>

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

<style>
  .below {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 0.5rem;
  }

  p {
    margin: 0;
  }
</style>
