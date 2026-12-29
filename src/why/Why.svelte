<script lang="ts">
  import de from '../i18n/de/why';
  import en from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { sentence } from './sentence';
  import type { Why } from './why';

  interface Props {
    /** Empty as long as there is nothing to explain. */
    why: Why | undefined;
    /** What stands there until then. */
    before?: string;
  }

  let { why, before }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<!-- The place is there from the start, so that screen readers notice what comes into it. -->
<p aria-live="polite">
  {#if why?.reason}
    {why.inGame ? `${t.inGame}: ` : ''}{sentence(why.reason, t)}
  {:else if why?.motif}
    {sentence(why.motif, t)}
  {:else if why?.theme}
    {t.theme}: {t[why.theme]}
  {:else if !why}
    {before}
  {/if}
</p>

<style>
  /* Two lines high even while it is empty, so that nothing moves when there is something to say. With
     large letters it may need more. */
  p {
    align-content: center;
    min-height: 2lh;
    margin: 0;
    font-size: 0.875rem;
  }
</style>
