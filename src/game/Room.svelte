<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** A `Layout`, or an empty board until that is there. */
    children: Snippet;
  }

  let { children }: Props = $props();
</script>

<!-- The room for a board and all that belongs to a game. Its size is known before any of that is
     loaded, so nothing moves then. -->
<div class="game">{@render children()}</div>

<style>
  /* Everything else stands below the board. The sizes are for the page, which belongs to
     App.svelte. */
  :global(:root:has(.game) .page) {
    --around: 17.5rem;
  }

  .game {
    --places: 'board' 'rest' / minmax(0, 1fr);
    --apart: 0.5rem 0 0;
  }

  /* In a wide window, all of it stands beside the board. That is as large then as the one to analyse
     with, and in the same place. */
  @media (width >= calc(320px + 25rem)) and (min-aspect-ratio: 6/5) {
    :global(:root:has(.game) .page) {
      --beside: calc(16px + 23rem);
      --around: 4.5rem;
    }

    .game {
      --places: 'board rest' / minmax(0, 1fr) var(--beside);
      --apart: 0 0 0 calc(16px + 1rem);
    }
  }
</style>
