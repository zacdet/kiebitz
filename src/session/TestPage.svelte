<script lang="ts" module>
  /** What the browser remembers for a page on which the test has ended. */
  const ENDED = 'test ended';

  /** Whether the test has ended on this page, which was loaded again or left since. */
  export const hasJustEnded = (): boolean => history.state === ENDED;
</script>

<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/placement';
  import dePractice from '../i18n/de/practice';
  import en from '../i18n/en/placement';
  import enPractice from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import { isWebsite } from '../platform';
  import { progress } from '../progress';
  import { newId } from '../progress/id';
  import type { Recorded } from '../progress/progress';
  import Reminder from '../progress/Reminder.svelte';
  import Flow from './Flow.svelte';
  import Outcome from './Outcome.svelte';
  import { placementTest, selfAssessments, testSoFar } from './placement';
  import { outcomeOf } from './played';
  import type { Round } from './round';

  const t = $derived(texts({ de, en }));
  const names = $derived(texts({ de: dePractice, en: enPractice }));

  /** The test, unless the player still has to answer the question before it. */
  let round = $state.raw<Round>();
  /** The results, as soon as the test is over. */
  let over = $state.raw<Recorded[]>();
  /** Whether nothing has been solved here so far, not even freely. */
  let isNew = $state(false);

  /** A test goes on where it was left, and one that is over stays over. */
  async function find() {
    const results = await progress.resultsKeptOrNot();
    isNew = results.length === 0;
    const test = testSoFar(results);
    round ??= test?.round;
    if (test?.isOver) over = results;
  }

  const looking = find();

  /**
   * Begins the test, unless it has begun since the question came up: in another window, or by a click
   * just before this one.
   */
  async function begin(selfAssessment?: number) {
    await find();
    round ??= placementTest(newId(), selfAssessment);
    beginPage();
  }

  /**
   * After its last puzzle, the test is not due any more. The browser remembers that it was here, so
   * that the outcome is still there when this page is loaded again.
   */
  function remember() {
    history.replaceState(ENDED, '');
  }

  function finish(results: Recorded[]) {
    over = results;
    beginPage();
  }
</script>

<PageName name={names.test} back="practise" isHidden />
{#await looking then}
  {#if round && over}
    <Outcome outcome={outcomeOf(round.occasion.round, over)!} notKept={progress.notKept} />
  {:else if round}
    <div class="test">
      <div><Flow {round} onlast={remember} onover={finish} /></div>
      <a href="#mixed">{t.skip}</a>
    </div>
  {:else}
    <h2>{t.question}</h2>
    <p>{t.purpose}</p>
    <p>{t.effect}</p>
    <div class="answers">
      {#each selfAssessments as { key, rating } (key)}
        <button onclick={() => begin(rating)}>{t[key]}</button>
      {/each}
      <a href="#mixed">{t.skip}</a>
    </div>
    <!-- Whoever opens the app for the first time sees this page and not the start page. -->
    {#if isWebsite && isNew}
      <div class="reminder"><Reminder hasResults={false} /></div>
    {/if}
  {/if}
{/await}

<style>
  /* As high as what the bar and the tabs leave of the window. So the way out stays at the bottom, even
     while the next puzzle is loading and there is nothing below the board. */
  .test {
    display: grid;
    /* Without this, wide buttons below the board would make the board wider than the page. */
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr auto;
    min-height: calc(100dvh - var(--taken));
    /* So high is the way out. The board leaves it that much. */
    --under: 2.25rem;
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  .reminder {
    margin-top: 0.5rem;
  }

  .answers {
    display: grid;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  button {
    min-height: 2.75rem;
    color: var(--ink);
    background: var(--press);
  }

  /* Where a system replaces the colours, there is no such ground. */
  @media (forced-colors: active) {
    button {
      border: 1px solid;
    }
  }

  a {
    align-content: center;
    justify-self: center;
    min-height: 2.75rem;
    color: var(--quiet);
  }

  .test > a {
    min-height: var(--under);
  }

  @media (pointer: coarse) {
    .test {
      --under: 2.75rem;
    }
  }
</style>
