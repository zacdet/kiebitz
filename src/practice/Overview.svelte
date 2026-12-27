<script lang="ts">
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import type { Recorded } from '../progress/progress';
  import { assess } from '../rating/rating';
  import { strategyRatings } from '../session/round';
  import { exercises } from './exercises';
  import { dueNow, mistakes } from './mistakes';
  import { standing } from './standing';
  import Standing from './Standing.svelte';

  const t = $derived(texts({ de, en }));

  const areas = Map.groupBy(exercises, ({ area }) => area);

  let results = $state.raw<Recorded[]>();
  let now = $state.raw(new Date());
  let notKept = $state(false);

  /** Has a new look at the results. Meanwhile, more may have come from another window. */
  async function refresh() {
    results = await progress.resultsKeptOrNot();
    now = new Date();
    notKept = progress.notKept;
  }

  void refresh();

  /** Whether the puzzles on strategy are too hard or too easy for the player, as far as is known. */
  function strategySuits(results: Recorded[]): 'hard' | 'easy' | undefined {
    const { rating, count } = assess(results).overall;
    if (count > 0 && rating < strategyRatings.from) return 'hard';
    if (count > 0 && rating > strategyRatings.to) return 'easy';
    return undefined;
  }
</script>

<svelte:window onfocus={refresh} />

<h2>{t.practise}</h2>
<p>{t.changesNothing}</p>
{#if results}
  {const due = $derived(dueNow(mistakes(results), now.getTime()).length)}
  {const suits = $derived(strategySuits(results))}
  {#if notKept}
    <p role="alert">{t.notKept}</p>
  {/if}
  <section class="mistakes">
    <h3>{t.mistakes}</h3>
    {#if due > 0}
      <p>{t.due}: {due}</p>
      <a class="primary" href="#practice/mistakes">{t.repeat}</a>
    {:else}
      <p>{t.comesAgain}</p>
    {/if}
  </section>
  {#each areas as [area, exercises] (area)}
    <section>
      <h3>{t[area]}</h3>
      {#if area === 'strategy' && suits}
        <p>{t[suits]}</p>
      {/if}
      <ul>
        {#each exercises as { key } (key)}
          <li>
            <a href="#practice/{key}">
              <Standing name={t[key]} standing={standing(key, results)} {now} />
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
{/if}

<style>
  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }

  section {
    margin-top: 1.5rem;
  }

  h3 {
    margin: 0;
    font-size: 1.125rem;
  }

  /* The button is next to both lines. */
  .mistakes {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 1rem;
    align-items: center;
  }

  .mistakes > * {
    grid-column: 1;
  }

  .mistakes .primary {
    grid-area: 1 / 2 / 3;
  }

  ul {
    padding: 0;
    margin: 0.25rem -0.5rem 0;
    list-style: none;
  }

  li a {
    display: grid;
    align-content: center;
    min-height: 2.75rem;
    padding: 0.25rem 0.5rem;
    border-radius: 0.375rem;
    color: inherit;
    text-decoration: none;
  }

  li a:hover {
    background: var(--press);
  }
</style>
