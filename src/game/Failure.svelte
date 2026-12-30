<!-- What there is instead of a page that could not be loaded, and the way to try it again -->
<script lang="ts">
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import MainButton from '../parts/MainButton.svelte';

  interface Props {
    text: string;
    retry: () => void;
  }

  let { text, retry }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<div class="look">
  <p role="alert">{text}</p>
  <MainButton onclick={retry}>{t.retry}</MainButton>
</div>

<style>
  .look {
    max-width: 38.5rem;
    margin: auto;
  }

  p {
    margin: 1rem 0 0.75rem;
  }
</style>
