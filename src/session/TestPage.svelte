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
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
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
      <div class="look skip"><GreyButton href="#mixed">{t.skip}</GreyButton></div>
    </div>
  {:else}
    <div class="look question">
      <h2>{t.question}</h2>
      <p>{t.purpose}</p>
      <p>{t.effect}</p>
      <div class="answers">
        <Box>
          {#each selfAssessments as { key, rating } (key)}
            <BoxRow leadsOn onclick={() => begin(rating)}>{t[key]}</BoxRow>
          {/each}
        </Box>
      </div>
      <div class="instead"><GreyButton href="#mixed">{t.skip}</GreyButton></div>
      <!-- Whoever opens the app for the first time sees this page and not the start page. -->
      {#if isWebsite && isNew}<Reminder hasResults={false} />{/if}
    </div>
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
    --under: 2.125rem;
  }

  /* It lies on nothing and does not move, whatever the puzzle says. */
  .skip {
    display: grid;
    place-content: center;
    min-height: var(--under);
  }

  @media (pointer: coarse) {
    .test {
      --under: 2.75rem;
    }
  }

  /* Where there is room, it does not stick to the bar. */
  .question {
    max-width: 28.75rem;
    padding-bottom: 0.5rem;
    margin: clamp(0px, 100dvh - var(--taken) - 32rem, 4rem) auto 0;
  }

  h2 {
    font-size: 1.375rem;
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  .answers {
    margin-top: 0.875rem;
  }

  .instead {
    display: flex;
    justify-content: flex-end;
    margin: 0.75rem 0 0.5rem;
  }
</style>
