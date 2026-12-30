<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** The board, and in the room to the right of it whatever belongs there. */
    board: Snippet;
    rest: Snippet;
    /** There is more than fits on a phone. Then the board stays in sight while somebody scrolls. */
    isLong?: boolean;
  }

  let { board, rest, isLong = false }: Props = $props();
</script>

<!-- The board has the same place and the same size, whatever there is around it. -->
<div class={{ layout: true, long: isLong }}>
  <div class="board">{@render board()}</div>
  <div class="rest">{@render rest()}</div>
</div>

<style>
  /* Where these parts go and how much room they get depends on the window. AnalysisPage.svelte sees
     to that. */
  .layout {
    display: grid;
    grid-template: var(--places);
    min-height: var(--height);
  }

  /* No wider than what is in it, so that the bar stands next to the board. */
  .board {
    grid-area: board;
    align-self: start;
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: calc(var(--board) + var(--bar));
    padding-right: var(--bar);
    margin: 0 auto;
  }

  /* No part of a grid could stay while its own row leaves. */
  .long {
    display: var(--scrolls, grid);
    flex-direction: column;
  }

  .long .board {
    position: var(--stays, relative);
    top: var(--stays-at, 0);
    /* What somebody drags off the board is above everything else. */
    z-index: 2;
    background: var(--ground);
  }

  .rest {
    grid-area: rest;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: var(--apart);
  }
</style>
