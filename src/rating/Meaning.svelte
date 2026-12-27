<script lang="ts">
  import de from '../i18n/de/rating';
  import en from '../i18n/en/rating';
  import { texts } from '../i18n/language.svelte';

  const t = $derived(texts({ de, en }));
</script>

<!-- What the range is, wherever the whole of it is on the rank -->
<p>{t.meaning}</p>

<style>
  p {
    margin: 0.5rem 0 0;
    font-size: 0.875rem;
    color: var(--quiet);
  }
</style>
