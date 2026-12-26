<script lang="ts">
  import de from '../i18n/de/why';
  import en from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { sentence } from './sentence';
  import type { Why } from './why';

  interface Props {
    /** Empty as long as there is no solution to explain. */
    why: Why | undefined;
  }

  let { why }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<!-- The place is there from the start, so that screen readers notice what comes into it. -->
<p aria-live="polite">
  {#if why?.gain}
    <strong>{t.solution}: {t[why.gain]}.</strong>
  {/if}
  {#if why?.motif}
    {sentence(why.motif, t)}
  {:else if why?.theme}
    {t.theme}: {t[why.theme]}
  {/if}
</p>

<style>
  p {
    margin: 0;
    font-size: 0.875rem;
  }

  strong {
    font-weight: 600;
  }
</style>
