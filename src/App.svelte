<script lang="ts">
  import type { Component } from 'svelte';
  import PuzzlePage from './exercise/PuzzlePage.svelte';
  import Home from './home/Home.svelte';
  import de from './i18n/de/practice';
  import en from './i18n/en/practice';
  import { language, languages, texts } from './i18n/language.svelte';
  import PracticePage from './practice/PracticePage.svelte';
  import { progress } from './progress';
  import ProgressPage from './progress/ProgressPage.svelte';
  import MixedPage from './session/MixedPage.svelte';
  import { isTestDue } from './session/placement';
  import RoundCounter from './session/RoundCounter.svelte';
  import TestPage from './session/TestPage.svelte';
  import Sources from './sources/Sources.svelte';

  /** The pages by the first part of their addresses. Everything else is the start page. */
  const pages: Record<string, Component> = {
    '#mixed': MixedPage,
    '#practice': PracticePage,
    '#puzzle': PuzzlePage,
    '#progress': ProgressPage,
    '#sources': Sources,
    '#test': TestPage,
  };

  let address = $state(location.hash);
  /** What comes after a slash is up to the page, like the exercise in "#practice/zugzwang". */
  const [name = '', part] = $derived(address.split('/'));
  /** What there is to see where the address names no page, as soon as that is clear. */
  let first = $state.raw<Component>();
  const Page = $derived(address ? (pages[name] ?? Home) : first);
  /** Until it is clear, the header already looks like that of the start page. */
  const isHome = $derived(!Page || Page === Home);

  const t = $derived(texts({ de, en }));
  /** Where the link at the top leads: from an exercise to all of them, otherwise to the start. */
  const up = $derived(
    part ? { address: '#practice', name: t.practise } : { address: '#start', name: 'Freibauer' },
  );
  const other = $derived(language.current === 'de' ? 'en' : 'de');

  $effect(() => {
    document.documentElement.lang = language.current;
  });

  /**
   * Whoever opens the app gets the test as long as it is due, and after that the start page. The
   * browser remembers where a test has just come to its end: there, its outcome still has to be.
   */
  async function decide() {
    first = undefined;
    const results = await progress.resultsKeptOrNot();
    first = history.state === 'test' || isTestDue(results) ? TestPage : Home;
  }

  if (!location.hash) void decide();

  function changePage() {
    address = location.hash;
    if (!address) void decide();
    // Every page starts at its top, wherever the last one was.
    scrollTo(0, 0);
  }
</script>

<svelte:window onhashchange={changePage} />

<div class={{ page: true, start: isHome || Page === TestPage }}>
  <header>
    <h1>
      {#if isHome}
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

  /* The links of the start page may need two rows, and the test has one of its own at the bottom. */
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
