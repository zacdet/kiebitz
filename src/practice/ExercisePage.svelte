<script lang="ts">
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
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
</script>

<RoundPage begin={(id) => exerciseRound(exercise, id)} about={name}>
  {#snippet children(over)}
    <PracticeOutcome {over} more>
      <Standing {name} standing={standing(exercise.key, over.results)} now={new Date()} />
    </PracticeOutcome>
  {/snippet}
</RoundPage>
