<script lang="ts">
  import { onMount } from 'svelte';
  import { engine } from '../engine';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import type { Summary } from './summary';
  import { describeEnd } from './wording';

  const t = $derived(texts({ de, en }));

  let games = $state.raw<Summary[]>();
  let notKept = $state(false);
  let notRead = $state(false);

  /** Has a new look at the games. Meanwhile, there may be more from another window. */
  async function refresh() {
    games = await progress.games.list();
    ({ notKept, notRead } = progress.games);
  }

  void refresh();

  // Many games take a lot of memory, and so does the engine. Nobody needs it here.
  onMount(() => engine.unload());

  const when = $derived(
    new Intl.DateTimeFormat(language.current, { dateStyle: 'medium', timeStyle: 'short' }),
  );
</script>

<svelte:window onfocus={refresh} />

<h2>{t.yourGames}</h2>
{#if games}
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {#if notRead}<p role="alert">{t.notRead}</p>{/if}
  <ul>
    {#each games as game (game.id)}
      {const { opponent, player } = $derived(game.beginning)}
      <li>
        <a href="#games/{game.id}">
          <span>{t.opponent} {opponent.number}</span>
          <span class="end">{describeEnd(game, t)}</span>
          <span class="quiet">{when.format(game.time)}</span>
          <span class="quiet">{t[player]}</span>
        </a>
      </li>
    {:else}
      {#if !notRead}<li><p>{t.noGames}</p></li>{/if}
    {/each}
  </ul>
{/if}

<style>
  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }

  ul {
    padding: 0;
    margin: 0.5rem 0;
    list-style: none;
  }

  /* Two lines: against whom and how it has ended, and below that when it was and with what. */
  a {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 1rem;
    align-content: center;
    min-height: 2.75rem;
    padding: 0.375rem 0.5rem;
    margin: 0 -0.5rem;
    border-radius: 0.375rem;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    background: var(--press);
  }

  .end,
  .quiet:last-child {
    text-align: right;
  }

  .quiet {
    font-size: 0.875rem;
    /* Otherwise, a line may begin with the comma of the date. */
    overflow-wrap: normal;
    color: var(--quiet);
  }
</style>
