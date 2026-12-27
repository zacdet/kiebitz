<script lang="ts">
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import RoundPage from '../session/RoundPage.svelte';
  import { dueNow, mistakes } from './mistakes';
  import PracticeOutcome from './PracticeOutcome.svelte';
  import { mistakesRound } from './rounds';

  const t = $derived(texts({ de, en }));

  /** Those that are due now stay the same for the whole round. */
  async function begin(id: string) {
    const due = dueNow(mistakes(await progress.resultsKeptOrNot()), Date.now());
    return due.length > 0 ? mistakesRound(due, id) : undefined;
  }
</script>

<RoundPage {begin} about={t.mistakes}>
  {#snippet children(over)}
    {const due = $derived(dueNow(mistakes(over.results), Date.now()).length)}
    <PracticeOutcome {over} more={due > 0}>
      {due > 0 ? `${t.due}: ${due}` : t.comesAgain}
    </PracticeOutcome>
  {/snippet}
  {#snippet nothing()}
    <h2>{t.mistakes}</h2>
    <p>{t.comesAgain}</p>
  {/snippet}
</RoundPage>
