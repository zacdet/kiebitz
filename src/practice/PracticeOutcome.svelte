<script lang="ts">
  import type { Snippet } from 'svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import Onward from '../session/Onward.svelte';
  import { isFrom } from '../session/played';
  import type { Over } from '../session/RoundPage.svelte';

  interface Props {
    over: Over;
    /** Whether there is anything left for another round. */
    more: boolean;
    /** What else there is to say. */
    children: Snippet;
  }

  let { over, more, children }: Props = $props();

  const t = $derived(texts({ de, en }));

  const mine = $derived(
    [...over.results, ...(over.fromGames?.attempts ?? [])].filter(isFrom(over.round)),
  );
  const solved = $derived(mine.filter(({ solved }) => solved).length);
</script>

<h2>{solved} {t.of} {mine.length} {t.solved}</h2>
{#if progress.notKept}
  <p role="alert">{t.notKept}</p>
{/if}
<div class="standing">{@render children()}</div>
<Onward onagain={more ? over.again : undefined} elsewhere={{ address: '#practice', name: t.all }} />

<style>
  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  .standing {
    margin-top: 1rem;
  }
</style>
