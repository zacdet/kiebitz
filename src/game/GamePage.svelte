<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';

  const t = $derived(texts({ de, en }));
</script>

<!-- What the game needs only comes when somebody opens the page. The size of the board is known before
     that, so nothing moves then. -->
<div class="game">
  <Loaded load={() => import('./GameBoard.svelte')} failed={t.notLoaded} isCode>
    {#snippet children({ default: GameBoard })}
      <GameBoard />
    {/snippet}
  </Loaded>
</div>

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
