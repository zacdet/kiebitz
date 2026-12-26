<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import { counter } from './counter.svelte';

  const t = $derived(texts({ de, en }));
</script>

{#if counter.current}
  <span>{counter.current.place} {t.of} {counter.current.length}</span>
{/if}

<style>
  span {
    font-variant-numeric: tabular-nums;
  }
</style>
