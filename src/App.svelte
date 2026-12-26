<script lang="ts">
  import TryOutBoard from './board/TryOutBoard.svelte';
  import { language, languages } from './i18n/language.svelte';

  const other = $derived(language.current === 'de' ? 'en' : 'de');

  $effect(() => {
    document.documentElement.lang = language.current;
  });
</script>

<div class="page">
  <header>
    <h1>Freibauer</h1>
    <button lang={other} onclick={() => (language.current = other)}>{languages[other]}</button>
  </header>
  <main>
    <TryOutBoard />
  </main>
</div>

<style>
  /* As wide as the board, which leaves room for what stands above and below it. In a low window
     the page scrolls before the board becomes too small to use. The second width leaves eight
     squares of whole pixels; older browsers cannot round and stay with the first. */
  .page {
    width: min(100% - 1rem, max(20rem, 100dvh - 7.5rem), 48rem);
    width: round(down, min(100% - 1rem, max(20rem, 100dvh - 7.5rem), 48rem), 8px);
    margin: auto;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 3.5rem;
  }

  h1 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 600;
  }

  button {
    height: 2.75rem;
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }
</style>
