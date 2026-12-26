<script lang="ts">
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '.';
  import type { Result } from './result';
  import { countSolved } from './solved';

  interface Props {
    /** What the numbers are about, for whoever wants to know more. */
    results?: Result[];
  }

  let { results = $bindable() }: Props = $props();
  const t = $derived(texts({ de, en }));

  let now = $state.raw(new Date());
  const solved = $derived(results && countSolved(results, now));

  /** Has a new look at the results. */
  export async function refresh() {
    try {
      results = await progress.results();
    } catch {
      results = undefined;
    }
    now = new Date();
  }

  void refresh();

  // The page may still be open when a new day begins.
  $effect(() => {
    const clock = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(clock);
  });
</script>

<!-- Meanwhile, puzzles may have been solved in another window. -->
<svelte:window onfocus={refresh} />

<span>{t.today}: <b>{solved?.today ?? '–'}</b></span>
<span>{t.total}: <b>{solved?.total ?? '–'}</b></span>

<style>
  span {
    display: block;
    color: var(--quiet);
  }

  b {
    font-weight: inherit;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
</style>
