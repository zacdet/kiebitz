<script lang="ts">
  import type { Component } from 'svelte';
  import PuzzlePage from './exercise/PuzzlePage.svelte';
  import Home from './home/Home.svelte';
  import { language, languages } from './i18n/language.svelte';
  import OfflineReady from './offline/OfflineReady.svelte';
  import ProgressPage from './progress/ProgressPage.svelte';
  import MixedPage from './session/MixedPage.svelte';
  import RoundCounter from './session/RoundCounter.svelte';
  import Sources from './sources/Sources.svelte';

  /** The pages by their addresses. Everything else is the start page. */
  const pages: Record<string, Component> = {
    '#mixed': MixedPage,
    '#puzzle': PuzzlePage,
    '#progress': ProgressPage,
    '#sources': Sources,
  };

  let address = $state(location.hash);
  const Page = $derived(pages[address] ?? Home);

  const other = $derived(language.current === 'de' ? 'en' : 'de');

  $effect(() => {
    document.documentElement.lang = language.current;
  });

  /** How many pixels the start page needs above and below the board */
  let around = $state(0);

  /**
   * Keeps an eye on that. Nobody can know it beforehand: how many lines the links and the reminder
   * take depends on the window, the language and the numbers. The board is a square, so the rest is
   * what makes the page higher than wide.
   */
  function measure(page: HTMLElement) {
    const observer = new ResizeObserver(([size]) => {
      const { width, height } = size!.contentRect;
      around = Math.ceil(height - width);
    });
    observer.observe(page);
    return () => observer.disconnect();
  }

  function changePage() {
    address = location.hash;
    // Every page starts at its top, wherever the last one was.
    scrollTo(0, 0);
  }
</script>

<svelte:window onhashchange={changePage} />

<div
  class="page"
  style:--measured="{Page === Home ? around : 0}px"
  {@attach Page === Home && measure}
>
  <header>
    <h1>
      {#if Page === Home}
        Freibauer
      {:else}
        <a href="#start">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Freibauer
        </a>
      {/if}
    </h1>
    {#if Page === Home}<OfflineReady />{/if}
    <RoundCounter />
    <button lang={other} onclick={() => (language.current = other)}>{languages[other]}</button>
  </header>
  <main>
    <Page />
  </main>
</div>

<style>
  /* As wide as the board, which leaves room for what stands above and below it. In a low window
     the page scrolls before the board becomes too small to use. The second width leaves eight
     squares of whole pixels; older browsers cannot round and stay with the first. */
  .page {
    /* This is enough for a puzzle. */
    --around: max(11rem, var(--measured));
    width: min(100% - 1rem, max(20rem, 100dvh - var(--around)), 48rem);
    width: round(down, min(100% - 1rem, max(20rem, 100dvh - var(--around)), 48rem), 8px);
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
