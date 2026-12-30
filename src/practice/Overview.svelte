<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import { pastBlunders } from '../game';
  import type { FromGames } from '../game/past-blunders';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import type { Recorded } from '../progress/progress';
  import { assess } from '../rating/rating';
  import { testSoFar } from '../session/placement';
  import { strategyMisfit } from '../session/round';
  import { exercises } from './exercises';
  import { dueNow, mistakes } from './mistakes';
  import { standing } from './standing';
  import Standing from './Standing.svelte';

  interface Props {
    /** The area whose exercises the player has come for, if any. */
    area?: string;
  }

  let { area: wanted }: Props = $props();

  const t = $derived(texts({ de, en }));

  const areas = Map.groupBy(exercises, ({ area }) => area);

  let results = $state.raw<Recorded[]>();
  let fromGames = $state.raw<FromGames>();
  let now = $state.raw(new Date());
  let notKept = $state(false);

  /** Has a new look at everything. Meanwhile, more may have come from another window. */
  async function refresh() {
    const looking = pastBlunders.look();
    results = await progress.resultsKeptOrNot();
    now = new Date();
    notKept = progress.notKept;
    // Only the mistakes have to wait for the games.
    fromGames = await looking;
  }

  void refresh();

  const show = (section: HTMLElement) => section.scrollIntoView();
</script>

<svelte:window onfocus={refresh} />

<PageName name={t.practise} />
<p>{t.changesNothing}</p>
{#if results}
  {const due = $derived(fromGames && dueNow(mistakes(results, fromGames), now.getTime()).length)}
  {const misfit = $derived(strategyMisfit(assess(results).overall.rating))}
  {const test = $derived(testSoFar(results))}
  {#if notKept}
    <p role="alert">{t.notKept}</p>
  {/if}
  {#if !test?.isOver}
    <section class="offer">
      <h2>{t.test}</h2>
      {#if test}
        <p>{t.goOnWith} {test.done + 1} {t.of} {test.round.length}</p>
        <a class="quiet" href="#test">{t.goOn}</a>
      {:else}
        <p>{t.findsRating}</p>
        <a class="quiet" href="#test">{t.begin}</a>
      {/if}
    </section>
  {/if}
  <section class="offer">
    <h2>{t.mixed}</h2>
    <p>{t.allKinds}</p>
    <a class="quiet" href="#mixed">{t.play}</a>
  </section>
  <section class="offer">
    <h2>{t.mistakes}</h2>
    {#if due}
      <p class="due">{t.due}: {due}</p>
      <a class="primary" href="#practice/mistakes">{t.repeat}</a>
    {:else}
      <!-- As long as nobody knows whether anything is due, this only keeps the place. -->
      <p class={{ due: true, open: due === undefined }}>{t.comesAgain}</p>
    {/if}
  </section>
  {#each areas as [area, exercises] (area)}
    <section {@attach area === wanted && show}>
      <h2>{t[area]}</h2>
      {#if area === 'strategy' && misfit}
        <p>{t[misfit]}</p>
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

  h2 {
    margin: 0;
    font-size: 1.125rem;
  }

  /* The link is next to both lines. */
  .offer {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 1rem;
    align-items: center;
  }

  .offer > * {
    grid-column: 1;
  }

  .offer a {
    grid-area: 1 / 2 / 3;
  }

  /* On a phone with large letters, it goes below them. */
  @container (width < 18rem) {
    .offer {
      grid-template-columns: minmax(0, 1fr);
    }

    .offer a {
      grid-area: auto;
      justify-self: start;
    }
  }

  .open {
    visibility: hidden;
  }

  /* On a phone, the longer text needs two lines. So nothing moves when the other one comes. */
  @container (width < 30rem) {
    .due {
      min-height: 2lh;
    }
  }

  /* Whoever has skipped the test has decided against it, and a mixed round is on the start page
     whenever it is time for one. So these are no buttons, unlike the link to the mistakes that are
     due. */
  .quiet {
    align-content: center;
    min-height: 2.75rem;
    color: var(--quiet);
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
