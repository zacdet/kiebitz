<script lang="ts">
  import { loadPuzzles, loadStrategy } from '../exercise/load';
  import { progress } from '../progress';
  import { newId } from '../progress/id';
  import type { NewResult } from '../progress/result';
  import Flow from './Flow.svelte';
  import Outcome from './Outcome.svelte';
  import { outcomeOf } from './played';
  import { mixedRound } from './round';

  const load = async () => (await Promise.all([loadPuzzles(), loadStrategy()])).flat();

  let round = $state.raw(mixedRound(newId()));
  /** What the round has led to, as soon as it is over. */
  let outcome = $state.raw(lastOutcome());

  /**
   * The browser remembers for this page which round is over. So its outcome is still there when the
   * page is loaded again. Without one, a new round begins, even if another was not finished.
   */
  async function lastOutcome() {
    const id: string | undefined = history.state?.round;
    return id === undefined ? undefined : outcomeOf(id, await progress.results().catch(() => []));
  }

  function finish(results: NewResult[]) {
    const id = round.occasion.round;
    history.replaceState({ round: id }, '');
    outcome = Promise.resolve(outcomeOf(id, results));
    // Like every page, it starts at its top. The button was at the bottom of the last one.
    scrollTo(0, 0);
  }

  function again() {
    history.replaceState(null, '');
    round = mixedRound(newId());
    outcome = Promise.resolve(undefined);
  }
</script>

{#await outcome then outcome}
  {#if outcome}
    <Outcome {outcome} notKept={progress.notKept} onagain={again} />
  {:else}
    <Flow {round} {load} onover={finish} />
  {/if}
{/await}
