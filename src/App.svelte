<script lang="ts">
  import type { Component } from 'svelte';
  import PuzzlePage from './exercise/PuzzlePage.svelte';
  import Home from './home/Home.svelte';
  import de from './i18n/de/practice';
  import en from './i18n/en/practice';
  import { language, languages, texts } from './i18n/language.svelte';
  import { beginPage, ignoreRest } from './page';
  import PracticePage from './practice/PracticePage.svelte';
  import ProfilePage from './profile/ProfilePage.svelte';
  import ProgressPage from './progress/ProgressPage.svelte';
  import MixedPage from './session/MixedPage.svelte';
  import RoundCounter from './session/RoundCounter.svelte';
  import Sources from './sources/Sources.svelte';

  /** The pages by the first part of their addresses. Everything else is the start page. */
  const pages: Record<string, Component> = {
    '#mixed': MixedPage,
    '#practice': PracticePage,
    '#puzzle': PuzzlePage,
    '#profile': ProfilePage,
    '#progress': ProgressPage,
    '#sources': Sources,
  };

  let address = $state(location.hash);
  /** What comes after a slash is up to the page, like the exercise in "#practice/zugzwang". */
  const [name = '', part] = $derived(address.split('/'));
  const Page = $derived(pages[name] ?? Home);

  const t = $derived(texts({ de, en }));
  /** Where the link at the top leads: from an exercise to all of them, otherwise to the start. */
  const up = $derived(
    part ? { address: '#practice', name: t.practise } : { address: '#start', name: 'Freibauer' },
  );
  const other = $derived(language.current === 'de' ? 'en' : 'de');

  $effect(() => {
    document.documentElement.lang = language.current;
  });

  function changePage() {
    address = location.hash;
    beginPage();
  }
</script>

<svelte:window
  onhashchange={changePage}
  onmousedowncapture={ignoreRest}
  onclickcapture={ignoreRest}
/>

<div class={{ page: true, start: Page === Home }}>
  <header>
    <h1>
      {#if Page === Home}
        Freibauer
      {:else}
        <a href={up.address}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          {up.name}
        </a>
      {/if}
    </h1>
    <RoundCounter />
    <button lang={other} onclick={() => (language.current = other)}>{languages[other]}</button>
  </header>
  <main>
    {#if Page === PracticePage}<PracticePage {part} />{:else}<Page />{/if}
  </main>
</div>

<style>
  /* As wide as the board, which leaves room for what stands above and below it. In a low window
     the page scrolls before the board becomes too small to use. The second width leaves eight
     squares of whole pixels; older browsers cannot round and stay with the first. */
  .page {
    --around: 11rem;
    width: min(100% - 1rem, max(20rem, 100dvh - var(--around)), 48rem);
    width: round(down, min(100% - 1rem, max(20rem, 100dvh - var(--around)), 48rem), 8px);
    margin: auto;
  }

  /* Its links may need two rows. */
  .start {
    --around: 14rem;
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

  a {
    display: flex;
    align-items: center;
    height: 2.75rem;
    padding-right: 0.5rem;
    margin-left: -0.5rem;
    color: inherit;
    text-decoration: none;
  }

  svg {
    width: 1.5rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  button {
    height: 2.75rem;
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }
</style>
