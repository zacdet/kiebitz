<script lang="ts">
  import { openSupply } from '../exercise/load';
  import PageName from '../frame/PageName.svelte';
  import { pastBlunders } from '../game';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import RoundEnd from '../session/RoundEnd.svelte';
  import RoundPage from '../session/RoundPage.svelte';
  import { dueNow, mistakes } from './mistakes';
  import PracticeOutcome from './PracticeOutcome.svelte';
  import { mistakesRound } from './rounds';

  const t = $derived(texts({ de, en }));

  /** Whether anything was due when the player came here, even if the app does not know it. */
  let waiting = $state(false);

  const lookThrough = () => pastBlunders.look();

  /** Those that are due now stay the same for the whole round. */
  async function begin(id: string) {
    const all = await Promise.all([progress.resultsKeptOrNot(), lookThrough()]);
    const due = dueNow(mistakes(...all), Date.now());
    waiting = due.length > 0;
    return mistakesRound(due, id, openSupply(), pastBlunders);
  }
</script>

<PageName name={t.mistakes} back="practise" isHidden />
<RoundPage {begin} about={t.mistakes} {lookThrough}>
  {#snippet children(over)}
    {const due = $derived(dueNow(mistakes(over.results, over.fromGames), Date.now()).length)}
    <PracticeOutcome {over} more={due > 0}>
      {due > 0 ? `${t.due}: ${due}` : t.comesAgain}
    </PracticeOutcome>
  {/snippet}
  {#snippet nothing()}
    <RoundEnd elsewhere={{ address: '#practice', name: t.all }}>
      {#snippet title()}<PageName name={t.mistakes} back="practise" />{/snippet}
      <p>{waiting ? t.newer : t.comesAgain}</p>
    </RoundEnd>
  {/snippet}
</RoundPage>

<style>
  p {
    margin: 0.5rem 0 0;
    color: var(--quiet);
  }
</style>
