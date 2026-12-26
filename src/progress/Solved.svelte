<script lang="ts">
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '.';
  import { countSolved } from './solved';

  const t = $derived(texts({ de, en }));

  let solved = $state.raw<ReturnType<typeof countSolved>>();

  /** Counts again. */
  export async function refresh() {
    try {
      solved = countSolved(await progress.results(), new Date());
    } catch {
      solved = undefined;
    }
  }

  void refresh();
</script>

<!-- Meanwhile a new day may have begun, or a puzzle been solved in another window. -->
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
