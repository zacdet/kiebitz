<script lang="ts">
  import { onMount } from 'svelte';
  import { engine } from '../engine';
  import PageName from '../frame/PageName.svelte';
  import deElo from '../i18n/de/elo';
  import de from '../i18n/de/game';
  import enElo from '../i18n/en/elo';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import { progress } from '../progress';
  import { describeCounting } from '../rating/elo-wording';
  import Games from './Games.svelte';
  import type { Summary } from './summary';

  const t = $derived(texts({ de, en }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));

  let games = $state.raw<Summary[]>();
  let notKept = $state(false);
  let notRead = $state(false);

  /** Has a new look at the games. Meanwhile, there may be more from another window. */
  async function refresh() {
    const list = await progress.games.list({ withHalts: true });
    games = list.games;
    notRead = !list.isAll;
    ({ notKept } = progress.games);
  }

  void refresh();

  // Many games take a lot of memory, and so does the engine. Nobody needs it here.
  onMount(() => engine.unload());
</script>

<svelte:window onfocus={refresh} />

<!-- The list has to be a child of the page itself, see `LongList.svelte`. -->
<div class="look">
  <div class="head">
    <PageName name={t.yourGames} back="play" />
    {#if notKept}
      <GreyButton disabled>{t.readIn} …</GreyButton>
    {:else}
      <GreyButton href="#read-in">{t.readIn} …</GreyButton>
    {/if}
  </div>
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {#if notRead}<p role="alert">{t.notRead}</p>{/if}
  {#if games?.length === 0 && !notRead}<p>{t.noGames}</p>{/if}
</div>
{#if games?.length}
  <Games {games} notes={describeCounting(games, eloTexts)} isBox />
{/if}

<style>
  /* As wide as the list */
  .look {
    max-width: 38.5rem;
    margin: auto;
  }

  /* With large letters, they stand below each other. */
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding-top: 0.25rem;
  }

  p {
    margin: 0.5rem 0.875rem 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
