<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import Outcome from './Outcome.svelte';
  import { outcomeOf } from './played';
  import { mixedRound } from './round';
  import RoundPage from './RoundPage.svelte';

  const t = $derived(texts({ de, en }));
</script>

<PageName name={t.mixed} back="practise" isHidden />
<RoundPage begin={mixedRound}>
  {#snippet children({ round, results, again })}
    <Outcome outcome={outcomeOf(round, results)!} notKept={progress.notKept} onagain={again} />
  {/snippet}
</RoundPage>
