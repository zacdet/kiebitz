<script lang="ts">
  import { openSupply } from '../exercise/load';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import RoundPage from '../session/RoundPage.svelte';
  import { dueNow, mistakes } from './mistakes';
  import PracticeOutcome from './PracticeOutcome.svelte';
  import { mistakesRound } from './rounds';

  const t = $derived(texts({ de, en }));

  /** Whether anything was due when the player came here, even if the app does not know it. */
  let waiting = $state(false);

  /** Those that are due now stay the same for the whole round. */
  async function begin(id: string) {
    const due = dueNow(mistakes(await progress.resultsKeptOrNot()), Date.now());
    waiting = due.length > 0;
    return mistakesRound(due, id, openSupply());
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
    <p>{waiting ? t.newer : t.comesAgain}</p>
    <p><a class="primary" href="#start">{t.onward}</a></p>
  {/snippet}
</RoundPage>

<style>
  .primary {
    display: inline-block;
  }
</style>
