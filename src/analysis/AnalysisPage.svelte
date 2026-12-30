<script lang="ts">
  import type { Color } from 'chessops/types';
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import { loadGame } from '../game/load';
  import { gameIn, reviewOf } from '../game/place';
  import de from '../i18n/de/analysis';
  import deFrame from '../i18n/de/frame';
  import deGame from '../i18n/de/game';
  import en from '../i18n/en/analysis';
  import enFrame from '../i18n/en/frame';
  import enGame from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';

  interface Props {
    /**
     * What to begin with: a position, as in `address.ts`, or a game of the player, as in
     * `game/place.ts`. Without either, it is the start of a game.
     */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));
  const tabNames = $derived(texts({ de: deFrame, en: enFrame }));

  const place = $derived(gameIn(part));
  const back = $derived(place && { address: reviewOf(place), name: gameTexts.review });

  /** Which side is at the bottom. It stays that way when somebody has set up another position. */
  let orientation = $state<Color>('white');
</script>

<!-- Whatever is on the board, this is where the tab leads. -->
<PageName name={tabNames.analyse} {back} isFirst isHidden />

<!-- What the board needs only comes when somebody opens the page. Its size is known before that, so
     nothing moves then. -->
<div class="analysis">
  <Loaded load={() => import('./AnalysisBoard.svelte')} failed={t.notLoaded} isCode>
    {#snippet children({ default: AnalysisBoard })}
      {#key part}
        {#if place}
          <Loaded load={() => loadGame(place.id)} failed={t.notLoaded} isCode>
            {#snippet children(game)}
              {#if game?.isOver}
                <AnalysisBoard {part} {game} ply={place.ply} bind:orientation />
              {:else}
                <!-- Without a board, the tab leads to one. -->
                <PageName name={tabNames.analyse} {back} isHidden />
                <!-- While a game goes on, nobody gets any help. -->
                <p>{game ? gameTexts.goesOn : gameTexts.notHere}</p>
              {/if}
            {/snippet}
          </Loaded>
        {:else}
          <AnalysisBoard {part} bind:orientation />
        {/if}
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
    --around: calc(var(--taken) + 14rem);
  }

  .analysis {
    --places: 'board' auto 'rest' 1fr / minmax(0, 1fr);
    --height: calc(100dvh - var(--taken) - 0.5rem);
    --apart: 0.5rem 0 0;
    /* So wide is each of the best moves at least. */
    --move: 5.75rem;
    /* Whoever compares a position with the picture it comes from has to scroll. */
    --with-picture: none / minmax(0, 1fr);
    --picture: 1;
  }

  /* On a phone, the board stays in sight meanwhile, below the bar at the top. In a lower window,
     nothing else would be left. */
  @media (max-aspect-ratio: 2/3) {
    @container (width < 36rem) {
      .analysis {
        --scrolls: flex;
        --stays: sticky;
        --stays-at: var(--header);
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
      --around: calc(var(--taken) + 1rem);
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
