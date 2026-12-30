<script lang="ts">
  import de from '../i18n/de/offline';
  import en from '../i18n/en/offline';
  import { texts } from '../i18n/language.svelte';
  import { isWebsite } from '../platform';
  import { offline } from './offline.svelte';

  const t = $derived(texts({ de, en }));
</script>

<!-- It keeps its place from the beginning, so nothing moves when it comes. The Mac app always works
     without the internet, and says nothing about it. -->
{#if isWebsite}<span class={{ waiting: !offline.ready }}>{t.ready}</span>{/if}

<style>
  span {
    display: inline-block;
    margin: 0 0.5rem;
  }

  .waiting {
    visibility: hidden;
  }
</style>
