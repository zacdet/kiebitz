<script lang="ts">
  import type { Color } from 'chessops/types';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import { loadGame } from '../game/load';
  import { gameIn, reviewOf } from '../game/place';
  import de from '../i18n/de/analysis';
  import deExercise from '../i18n/de/exercise';
  import deFrame from '../i18n/de/frame';
  import deGame from '../i18n/de/game';
  import en from '../i18n/en/analysis';
  import enExercise from '../i18n/en/exercise';
  import enFrame from '../i18n/en/frame';
  import enGame from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import Layout from './Layout.svelte';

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
  const exerciseTexts = $derived(texts({ de: deExercise, en: enExercise }));
  const tabNames = $derived(texts({ de: deFrame, en: enFrame }));

  const place = $derived(gameIn(part));
  const back = $derived(place && { address: reviewOf(place), name: gameTexts.review });

  /** Which side is at the bottom. It stays that way when somebody has set up another position. */
  let orientation = $state<Color>('white');
</script>

<!-- Whatever is on the board, this is where the tab leads. -->
<PageName name={tabNames.analyse} {back} isFirst isHidden />

{#snippet waiting()}
  <Layout>
    {#snippet board()}<EmptyBoard />{/snippet}
  </Layout>
{/snippet}

{#snippet failing(text: string, retry: () => void)}
  <div class="look">
    <p role="alert">{text}</p>
    <MainButton onclick={retry}>{exerciseTexts.retry}</MainButton>
  </div>
{/snippet}

<!-- What the board needs only comes when somebody opens the page. Its size is known before that, so
     nothing moves then. -->
<Loaded
  load={() => import('./AnalysisBoard.svelte')}
  failed={t.notLoaded}
  isCode
  {waiting}
  {failing}
>
  {#snippet children({ default: AnalysisBoard })}
    {#key part}
      {#if place}
        <Loaded load={() => loadGame(place.id)} failed={t.notLoaded} isCode {waiting} {failing}>
          {#snippet children(game)}
            {#if game?.isOver}
              <AnalysisBoard {part} {game} ply={place.ply} bind:orientation />
            {:else}
              <!-- Without a board, the tab leads to one. -->
              <PageName name={tabNames.analyse} {back} isHidden />
              <!-- While a game goes on, nobody gets any help. -->
              <div class="look"><p>{game ? gameTexts.goesOn : gameTexts.notHere}</p></div>
            {/if}
          {/snippet}
        </Loaded>
      {:else}
        <AnalysisBoard {part} bind:orientation />
      {/if}
    {/key}
  {/snippet}
</Loaded>
