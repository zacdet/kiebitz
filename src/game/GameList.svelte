<script lang="ts">
  import { onMount } from 'svelte';
  import { engine } from '../engine';
  import PageName from '../frame/PageName.svelte';
  import deElo from '../i18n/de/elo';
  import de from '../i18n/de/game';
  import enElo from '../i18n/en/elo';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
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

<div>
  <PageName name={t.yourGames} back="play" />
  <a href="#read-in">{t.readIn}</a>
</div>
{#if games}
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {#if notRead}<p role="alert">{t.notRead}</p>{/if}
  {#if games.length}
    <Games {games} notes={describeCounting(games, eloTexts)} />
  {:else if !notRead}
    <p>{t.noGames}</p>
  {/if}
{/if}

<style>
  /* With large letters, they stand below each other. */
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 1rem;
  }

  a {
    padding-block: 0.75rem;
    color: inherit;
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
