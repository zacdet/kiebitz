<script lang="ts">
  import { untrack } from 'svelte';
  import { demos } from '../../content/demos';
  import DemoBoard from '../exercise/DemoBoard.svelte';
  import LoadedPuzzle from '../exercise/LoadedPuzzle.svelte';
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import { progress } from '../progress';
  import RoundPage from '../session/RoundPage.svelte';
  import type { exercises } from './exercises';
  import PracticeOutcome from './PracticeOutcome.svelte';
  import { exerciseRound } from './rounds';
  import { standing } from './standing';
  import Standing from './Standing.svelte';

  interface Props {
    /** It never changes: another exercise needs another page. */
    exercise: (typeof exercises)[number];
  }

  let { exercise }: Props = $props();

  const t = $derived(texts({ de, en }));

  const name = $derived(`${t[exercise.area]}: ${t[exercise.key]}`);

  const demo = untrack(() => demos[exercise.key]);

  /** The player has gone on without the demo, whether it was over or not. */
  let hasLeftDemo = $state(false);

  /** The demo comes by itself until there is a first result. */
  async function hasNoResult() {
    return standing(exercise.key, await progress.resultsKeptOrNot()).tried === 0;
  }

  function goOn() {
    hasLeftDemo = true;
    beginPage();
  }
</script>

<PageName {name} back="practise" isHidden />
<LoadedPuzzle load={hasNoResult}>
  {#snippet children(isNew)}
    {#if isNew && !hasLeftDemo}
      <DemoBoard {demo} about={name} onleave={goOn} />
    {:else}
      <RoundPage begin={(id) => exerciseRound(exercise, id)} about={name} {demo}>
        {#snippet children(over)}
          <PracticeOutcome {over} more>
            <Standing {name} standing={standing(exercise.key, over.results)} now={new Date()} />
          </PracticeOutcome>
        {/snippet}
      </RoundPage>
    {/if}
  {/snippet}
</LoadedPuzzle>
