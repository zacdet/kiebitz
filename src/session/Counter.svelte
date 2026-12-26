<script module lang="ts">
  /** Which puzzle of a round is on the board. The top of the page shows it all the time. */
  export const counter = $state<{ current: { place: number; length: number } | undefined }>({
    current: undefined,
  });
</script>

<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';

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
