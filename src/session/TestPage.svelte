<script lang="ts">
  import de from '../i18n/de/placement';
  import en from '../i18n/en/placement';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import { newId } from '../progress/id';
  import type { Recorded } from '../progress/progress';
  import Flow from './Flow.svelte';
  import Outcome from './Outcome.svelte';
  import { answers, lastTest, placementTest } from './placement';
  import { outcomeOf } from './played';
  import type { Round } from './round';

  const t = $derived(texts({ de, en }));

  /** The test, unless the player still has to answer the question before it. */
  let round = $state.raw<Round>();
  /** The results, as soon as the test is over. */
  let over = $state.raw<Recorded[]>();

  /** A test goes on where it was left, and one that is over stays over. */
  async function find() {
    const results = await progress.resultsKeptOrNot();
    const last = lastTest(results);
    round = last?.round;
    if (last?.isOver) over = results;
  }

  const looking = find();

  function begin(selfAssessment?: number) {
    round = placementTest(newId(), selfAssessment);
    // Like every page, it starts at its top.
    scrollTo(0, 0);
  }

  /**
   * After its last puzzle the test is not due any more, and whoever opens the app gets the start page.
   * The browser remembers that it was here, so that the outcome is there if this page is loaded again.
   */
  function remember() {
    history.replaceState('test', '');
  }

  function finish(results: Recorded[]) {
    over = results;
    scrollTo(0, 0);
  }
</script>

{#await looking then}
  {#if round && over}
    <Outcome
      outcome={outcomeOf(round.occasion.round, over)!}
      notKept={progress.notKept}
      onagain={() => (location.hash = '#mixed')}
    />
  {:else if round}
    <div class="test">
      <div><Flow {round} onlast={remember} onover={finish} /></div>
      <a href="#mixed">{t.skip}</a>
    </div>
  {:else}
    <h2>{t.question}</h2>
    <p>{t.purpose}</p>
    <div class="answers">
      {#each answers as { key, rating } (key)}
        <button onclick={() => begin(rating)}>{t[key]}</button>
      {/each}
      <a href="#mixed">{t.skip}</a>
    </div>
  {/if}
{/await}

<style>
  /* As high as the window below the header. So the way out stays at the bottom, even while the next
     puzzle is loading and there is nothing below the board. */
  .test {
    display: grid;
    grid-template-rows: 1fr auto;
    min-height: calc(100dvh - 3.5rem);
  }

  p {
    margin: 0.25rem 0 1rem;
    color: var(--quiet);
  }

  .answers {
    display: grid;
    gap: 0.5rem;
  }

  button {
    min-height: 2.75rem;
    color: var(--ink);
    background: var(--press);
  }

  a {
    align-content: center;
    justify-self: center;
    min-height: 2.75rem;
    color: var(--quiet);
  }
</style>
