<script lang="ts">
  import { progress } from '../progress';
  import Outcome from './Outcome.svelte';
  import { outcomeOf } from './played';
  import { mixedRound } from './round';
  import RoundPage from './RoundPage.svelte';
</script>

<RoundPage begin={mixedRound}>
  {#snippet children({ round, results, again })}
    <Outcome outcome={outcomeOf(round, results)!} notKept={progress.notKept} onagain={again} />
  {/snippet}
</RoundPage>
