<script lang="ts">
  import type { Snippet } from 'svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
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

  const mine = $derived(over.results.filter(isFrom(over.round)));
  const solved = $derived(mine.filter(({ solved }) => solved).length);
</script>

<h2>{solved} {t.of} {mine.length} {t.solved}</h2>
{#if progress.notKept}
  <p role="alert">{t.notKept}</p>
{/if}
<div class="standing">{@render children()}</div>
<div class="next">
  <a class="primary" href="#start">{t.onward}</a>
  {#if more}<button class="quiet" onclick={over.again}>{t.again}</button>{/if}
  <a class="quiet" href="#practice">{t.all}</a>
</div>

<style>
  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  .standing {
    margin: 1rem 0 1.5rem;
  }

  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    /* On a phone, all three fit side by side only like this. */
    column-gap: min(1.5rem, 4vw);
  }

  .quiet {
    line-height: 2.75rem;
    text-decoration: underline;
    color: var(--quiet);
  }
</style>
