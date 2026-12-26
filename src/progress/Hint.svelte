<script lang="ts">
  import de from '../i18n/de/hint';
  import en from '../i18n/en/hint';
  import { texts } from '../i18n/language.svelte';
  import { hint } from './hint';

  const { hasProgress }: { hasProgress: boolean } = $props();
  const t = $derived(texts({ de, en }));
</script>

{#await hint(hasProgress) then current}
  {#if current === 'save'}
    <p class="hint">{t.mayBeDeleted} <a href="#progress">{t.save}</a></p>
  {:else if current === 'readIn'}
    <p class="hint">{t.practisedBefore} <a href="#progress">{t.readIn}</a></p>
  {/if}
{:catch}
  <!-- Whoever forbids the website to remember anything gets no hints. -->
{/await}

<style>
  p {
    margin: 0.5rem 0 0;
    color: var(--quiet);
  }

  a {
    color: var(--ink);
  }
</style>
