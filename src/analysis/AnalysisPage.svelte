<script lang="ts">
  import type { Color } from 'chessops/types';
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/analysis';
  import en from '../i18n/en/analysis';
  import { texts } from '../i18n/language.svelte';

  interface Props {
    /** The position to begin with, as in `address.ts`. Without one, it is the start of a game. */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));

  /** Which side is at the bottom. It stays that way when somebody has set up another position. */
  let orientation = $state<Color>('white');
</script>

<!-- What the board needs only comes when somebody opens the page. Its size is known before that, so
     nothing moves then. -->
<div class="analysis">
  <Loaded load={() => import('./AnalysisBoard.svelte')} failed={t.notLoaded} isCode>
    {#snippet children({ default: AnalysisBoard })}
      {#key part}
        <AnalysisBoard {part} bind:orientation />
      {/key}
    {/snippet}
  </Loaded>
</div>

<style>
  /* The bar stands beside the board, and everything else below it. The sizes are for the page, which
     belongs to App.svelte. */
  :global(:root:has(.analysis) .page) {
    --bar: 16px;
    --beside: var(--bar);
    --around: 17.5rem;
  }

  .analysis {
    --places: 'board' auto 'rest' 1fr / minmax(0, 1fr);
    --height: calc(100dvh - var(--header) - 0.5rem);
    --apart: 0.5rem 0 0;
    /* So wide is each of the best moves at least. */
    --move: 5.75rem;
    /* Whoever compares a position with the picture it comes from has to scroll. */
    --with-picture: none / minmax(0, 1fr);
    --picture: 1;
  }

  /* On a phone, the board stays in sight meanwhile. In a lower window, nothing else would be left. */
  @media (max-aspect-ratio: 2/3) {
    @container (width < 36rem) {
      .analysis {
        --scrolls: flex;
        --stays: sticky;
        --parts: contents;
      }
    }
  }

  /* There, the picture has room at the right. */
  @container (width >= 36rem) {
    .analysis {
      --with-picture: 1fr / minmax(0, 1fr) 13rem;
      --picture: auto;
    }
  }

  /* In a wide window, all of it stands beside the board. */
  @media (width >= calc(320px + 25rem)) and (min-aspect-ratio: 6/5) {
    :global(:root:has(.analysis) .page) {
      --beside: calc(var(--bar) + 23rem);
      --around: 4.5rem;
    }

    .analysis {
      --places: 'board rest' auto / minmax(0, 1fr) 23rem;
      --height: 0;
      --apart: 0 0 0 1rem;
      --move: 100%;
      --with-picture: auto minmax(11rem, 1fr) / minmax(0, 1fr);
      --picture: auto;
    }
  }
</style>
