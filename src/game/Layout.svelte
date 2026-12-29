<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    board: Snippet;
    rest: Snippet;
  }

  let { board, rest }: Props = $props();
</script>

<div class="layout">
  <div class="board">{@render board()}</div>
  <div class="rest">{@render rest()}</div>
</div>

<style>
  /* Where these parts go and how much room they get depends on the window. Room.svelte sees to
     that. */
  .layout {
    display: grid;
    grid-template: var(--places);
    min-height: var(--height, 0);
  }

  .board {
    /* In here, there is nothing beside it. So an empty board is as wide as any other. */
    --beside: 0px;
    grid-area: board;
    align-self: start;
  }

  .rest {
    grid-area: rest;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: var(--apart);
  }
</style>
