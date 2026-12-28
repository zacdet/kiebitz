<script lang="ts">
  import { charToRole } from 'chessops/util';
  import Piece from '../board/Piece.svelte';

  /** A move like "Nxf7+". */
  let { san }: { san: string } = $props();

  // Castling is written with another letter, so these always stand for a piece.
  const parts = $derived(san.split(/([KQRBN])/).filter(Boolean));
</script>

<!-- White pieces for both sides, as in books. They can be seen on any ground. -->
<span class="move">
  {#each parts as part}
    {#if /[KQRBN]/.test(part)}
      <span class="piece"><Piece color="white" role={charToRole(part)!} /></span>
    {:else}
      {part}
    {/if}
  {/each}
</span>

<style>
  .move {
    white-space: nowrap;
  }

  /* As high as the letters around it, so that it does not lift the line */
  .piece {
    display: inline-block;
    width: 1.25em;
    height: 1.25em;
    vertical-align: -0.25em;
  }
</style>
