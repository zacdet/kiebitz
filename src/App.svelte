<script lang="ts">
  import type { Component } from 'svelte';
  import { gameIn, reviewOf } from './game/place';
  import Home from './home/Home.svelte';
  import deGame from './i18n/de/game';
  import de from './i18n/de/practice';
  import deProfile from './i18n/de/profile';
  import enGame from './i18n/en/game';
  import en from './i18n/en/practice';
  import enProfile from './i18n/en/profile';
  import { language, languages, texts } from './i18n/language.svelte';
  import OfflineReady from './offline/OfflineReady.svelte';
  import { beginPage, ignoreRest, type Pages } from './page';
  import { hasExercises } from './practice/exercises';
  import { progress } from './progress';
  import { isTestDue } from './session/placement';
  import RoundCounter from './session/RoundCounter.svelte';
  import TestPage, { hasJustEnded } from './session/TestPage.svelte';

  /** The pages of all folders. Any other address leads to the start page. */
  const pages: Record<string, Component> = Object.assign(
    {},
    ...Object.values(import.meta.glob<Pages>('./*/pages.ts', { eager: true, import: 'default' })),
  );

  let address = $state(location.hash);
  /** Where the player was before they opened this game. They may have analysed it since. */
  let before = $state('');
  /**
   * After the first slash, there may be an exercise as in "#practice/zugzwang", an area, a game, an
   * opening, or a position. All of it belongs together, even if there are more slashes in it.
   */
  const [name = '', part] = $derived(address.split(/\/(.*)/));
  /** What there is to see without any address, as soon as that is clear. */
  let first = $state.raw<Component>();
  const Page = $derived(address ? (pages[name] ?? Home) : first);

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));
  const profileTexts = $derived(texts({ de: deProfile, en: enProfile }));
  /**
   * Where the link at the top leads: from an exercise, a game or an opening to all of them, from the
   * games and from a file with others to where the player plays, and otherwise to the start. Whoever
   * has opened a game from a file, or looks at the games of an opening, gets from each of them back
   * to the others, and whoever analyses a game back to its review.
   */
  const up = $derived.by(() => {
    if (name === '#practice' && part && !hasExercises(part)) {
      return { address: '#practice', name: t.practise };
    }
    if (name === '#games' && part) {
      if (before === '#read-in') return { address: before, name: gameTexts.readIn };
      if (before.startsWith('#profile/')) return { address: before, name: profileTexts.opening };
      return { address: '#games', name: gameTexts.yourGames };
    }
    if (name === '#games' || name === '#read-in') return { address: '#play', name: gameTexts.play };
    if (name === '#profile' && part) return { address: '#profile', name: profileTexts.profile };
    const analysed = name === '#analysis' ? gameIn(part) : undefined;
    if (analysed) return { address: reviewOf(analysed), name: gameTexts.review };
    return { address: '#start', name: 'Freibauer' };
  });
  const other = $derived(language.current === 'de' ? 'en' : 'de');

  $effect(() => {
    document.documentElement.lang = language.current;
  });

  /**
   * Whoever opens the app gets the test as long as it is due, and after that the start page. But
   * where a test has just ended, its outcome stays.
   */
  async function decide() {
    const results = await progress.resultsKeptOrNot();
    first = hasJustEnded() || isTestDue(results) ? TestPage : Home;
  }

  if (!location.hash) void decide();

  /**
   * Makes the board of the start page as large as the window allows. Nobody can know that size
   * beforehand: how many lines the links and the reminder take depends on how wide the page is and on
   * the language. So whenever something changes, it starts with the largest board and makes it smaller
   * until there is room for the rest. The sizes in between never show. What does show is a board that
   * gets smaller because the reminder comes later than the page.
   */
  function fit(page: HTMLElement) {
    let around = 0;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      const before = around;
      const board = page.querySelector('.board')!;
      let needed = 0;
      do {
        around = needed;
        page.style.setProperty('--measured', `${around}px`);
        const [all, square] = [page, board].map((box) => box.getBoundingClientRect().height);
        // This is what stands above and below the board.
        needed = Math.ceil(all! - square!);
      } while (needed > around);
      if (around === before) return;
      // So the page itself has another size now. If that happens while a browser is watching, it
      // reports an error. This looks away until the next frame.
      observer.disconnect();
      frame = requestAnimationFrame(() => observer.observe(page));
    });
    observer.observe(page);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      page.style.removeProperty('--measured');
    };
  }

  async function changePage() {
    // Until it is clear what comes, the page before stays.
    if (!location.hash) await decide();
    if (name !== '#analysis' && !(name === '#games' && part)) before = address;
    address = location.hash;
    beginPage();
  }
</script>

<svelte:window
  onhashchange={changePage}
  onmousedowncapture={ignoreRest}
  onclickcapture={ignoreRest}
/>

<!-- Until it is clear which page comes, nobody can know how wide its header is. So all of it comes at
     once. -->
<div class="page" hidden={!Page} {@attach Page === Home && fit}>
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
    <div class="end">
      {#if Page === Home}<OfflineReady />{/if}
      <button lang={other} onclick={() => (language.current = other)}>{languages[other]}</button>
    </div>
  </header>
  <main>
    <!-- Most pages have no property for it. They ignore it. -->
    <Page {...{ part }} />
  </main>
</div>

<style>
  /* As wide as the board, which leaves room for what stands around it. In a low window
     the page scrolls before the board becomes too small to use. The texts need more width than that
     when the letters are large. Then the board stands in the middle of the page. */
  .page {
    --header: 3.5rem;
    /* This is enough for a puzzle. What the start page needs is measured. */
    --puzzle: 11rem;
    --around: max(var(--puzzle), var(--measured, 0px));
    --board: max(320px, 100dvh - var(--around));
    /* Only the analysis board and the boards for games have something there. */
    --beside: 0px;
    width: min(100% - 1rem, max(20rem, var(--board) + var(--beside)), 48rem + var(--beside));
    margin: auto;
    container-type: inline-size;
  }

  /* This leaves eight squares of whole pixels. Browsers that cannot round must not even see it: for
     them, a width with a variable in it would be none at all, and not the one from above. */
  @supports (width: round(down, 1px, 1px)) {
    .page {
      --board: round(down, max(320px, 100dvh - var(--around)), 8px);
      width: round(
        down,
        min(100% - 1rem, max(20rem, var(--board) + var(--beside)), 48rem + var(--beside)),
        8px
      );
    }
  }

  /* In a lower window the board is so narrow that the reason stands above the arrows. */
  @media (height < 44rem) {
    .page {
      --puzzle: 12.5rem;
    }
  }

  /* Where it is as narrow as on a phone, what the player can ask for has a row of its own. */
  @media (height < 37.5rem), (width < 26rem) {
    .page {
      --puzzle: 15.25rem;
    }
  }

  /* The test has a row of its own at the bottom. What stands around the board is always the same
     there, so nothing has to be measured, and the board keeps its size to the last puzzle. */
  .page:has(:global(.test)) {
    --around: 14rem;
  }

  /* The same as above, but it already happens in a higher window. */
  @media (height < 47rem) {
    .page:has(:global(.test)) {
      --around: 15rem;
    }
  }

  /* On a phone with large letters, even a single word may be too long. */
  @container (width < 18rem) {
    main {
      hyphens: auto;
      overflow-wrap: break-word;
    }
  }

  /* There, the title needs a line of its own as well. */
  header,
  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }

  header {
    min-height: var(--header);
  }

  .end {
    justify-content: flex-end;
    margin-left: auto;
  }

  h1 {
    margin: 0 auto 0 0;
    font-size: 1.25rem;
    font-weight: 600;
  }

  /* With large letters, a name of two words needs two lines. */
  a {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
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
