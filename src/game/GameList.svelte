<script lang="ts">
  import { onMount } from 'svelte';
  import { engine } from '../engine';
  import { describeDate } from '../i18n/date';
  import deElo from '../i18n/de/elo';
  import de from '../i18n/de/game';
  import enElo from '../i18n/en/elo';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import { describeCounting } from '../rating/elo-wording';
  import type { Summary } from './summary';
  import { describeEnd, describeOpponent } from './wording';

  const t = $derived(texts({ de, en }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));

  let games = $state.raw<Summary[]>();
  /**
   * So many of them have a line. In a large window, a long page takes a lot of memory, even where
   * nobody looks at it.
   */
  let shown = $state(20);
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

  /** Doubles the lines as soon as less than a quarter of them is left below the window. */
  function goOn(last: HTMLElement) {
    const observer = new IntersectionObserver(
      (changes) => {
        if (changes.some(({ isIntersecting }) => isIntersecting)) shown *= 2;
      },
      { rootMargin: `0px 0px ${(shown / 4) * last.offsetHeight}px` },
    );
    observer.observe(last);
    return () => observer.disconnect();
  }

  const counting = $derived(describeCounting(games ?? [], eloTexts));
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
    <!-- Whoever has the list read out hears how many there are, although most of them are not here
         yet. -->
    {#each games.slice(0, shown) as game, i (game.id)}
      {const { player, source } = $derived(game.beginning)}
      <li aria-setsize={games.length} aria-posinset={i + 1} {@attach i === shown - 1 && goOn}>
        <a href="#games/{game.id}">
          <span class="line">
            <span>{describeOpponent(game.beginning, t)}</span>
            <span>{describeEnd(game, t)}</span>
          </span>
          <span class="line">
            <span class="quiet">
              {source
                ? source.date && describeDate(source.date, language.current)
                : when.format(game.time)}
            </span>
            <span class="quiet">{t[player]}</span>
          </span>
          <span class="quiet">{counting[i]}</span>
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

  /* Three lines: against whom and how it has ended, when it was and with what, and whether it
     counts. */
  a {
    display: grid;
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

  .line {
    display: flex;
    gap: 0 1rem;
  }

  /* Large letters may not leave enough room for both. */
  .line:first-child {
    flex-wrap: wrap;
  }

  .line > :last-child {
    margin-left: auto;
  }

  .quiet {
    font-size: 0.875rem;
    /* Otherwise, a line may begin with the comma of the date. */
    overflow-wrap: normal;
    color: var(--quiet);
  }
</style>
