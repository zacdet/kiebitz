<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** A `Layout`, or an empty board until that is there. */
    children: Snippet;
    /** There is more to see than during a game. So all of it goes down to the end of the window. */
    isLong?: boolean;
  }

  let { children, isLong = false }: Props = $props();
</script>

<!-- The room for a board and all that belongs to a game. Its size is known before any of that is
     loaded, so nothing moves then. -->
<div class={{ game: true, long: isLong }}>{@render children()}</div>

<style>
  /* Everything else stands below the board. The sizes are for the page, which belongs to
     App.svelte. */
  :global(:root:has(.game) .page) {
    --around: calc(var(--taken) + 14rem);
  }

  .game {
    --places: 'board' auto 'rest' 1fr / minmax(0, 1fr);
    --apart: 0.5rem 0 0;
    --curve: 3rem;
  }

  :global(:root:has(.game.long) .page) {
    --around: calc(var(--taken) + 16.5rem);
  }

  .long {
    --height: calc(100dvh - var(--taken) - 0.5rem);
  }

  /* In a wide window, all of it stands beside the board. That is as large then as the one to analyse
     with, and in the same place. */
  @media (width >= calc(320px + 25rem)) and (min-aspect-ratio: 6/5) {
    :global(:root:has(.game) .page),
    :global(:root:has(.game.long) .page) {
      --beside: calc(16px + 23rem);
      --around: calc(var(--taken) + 1rem);
    }

    .game {
      --places: 'board rest' auto / minmax(0, 1fr) var(--beside);
      --apart: 0 0 0 calc(16px + 1rem);
      --height: 0;
      --curve: 6rem;
    }
  }
</style>
