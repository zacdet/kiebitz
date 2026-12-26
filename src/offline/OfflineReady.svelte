<script lang="ts">
  import de from '../i18n/de/offline';
  import en from '../i18n/en/offline';
  import { texts } from '../i18n/language.svelte';
  import { offline } from './offline.svelte';

  const t = $derived(texts({ de, en }));
</script>

{#if offline.ready}<span>{t.ready}</span>{/if}

<style>
  span {
    margin-left: auto;
    margin-right: 1rem;
    color: var(--quiet);
  }
</style>
