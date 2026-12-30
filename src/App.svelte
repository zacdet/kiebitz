<script lang="ts">
  import Bar from './frame/Bar.svelte';
  import { language } from './i18n/language.svelte';
  import { leaveBar } from './parts/main-button';
  import { beginPage, ignoreRest, visited, type Pages } from './page';
  import { progress } from './progress';
  import { isTestDue } from './session/placement';
  import { hasJustEnded } from './session/TestPage.svelte';

  /** The pages of all folders. Any other address leads to the start page. */
  const pages: Partial<Pages> & Pick<Pages, '#start' | '#test'> = Object.assign(
    {},
    ...Object.values(import.meta.glob<Pages>('./*/pages.ts', { eager: true, import: 'default' })),
  );

  let address = $state(location.hash);
  /**
   * After the first slash, there may be an exercise as in "#practice/zugzwang", an area, a game, an
   * opening, or a position. All of it belongs together, even if there are more slashes in it.
   */
  const [name = '', part] = $derived(address.split(/\/(.*)/));
  /** What there is to see without any address, as soon as that is clear. */
  let first = $state<'#start' | '#test'>();
  const current = $derived.by(() => {
    if (address) return pages[name as keyof Pages] ?? pages['#start'];
    return first && pages[first];
  });
  const Page = $derived(current?.page);

  $effect(() => {
    document.documentElement.lang = language.current;
  });

  /**
   * Whoever opens the app gets the test as long as it is due, and after that the start page. But
   * where a test has just ended, its outcome stays.
   */
  async function decide() {
    const results = await progress.resultsKeptOrNot();
    first = hasJustEnded() || isTestDue(results) ? '#test' : '#start';
  }

  if (!location.hash) void decide();

  async function changePage() {
    // Until it is clear what comes, the page before stays.
    if (!location.hash) await decide();
    visited.push(address);
    address = location.hash;
    beginPage();
  }
</script>

<svelte:window
  onhashchange={changePage}
  onmousedowncapture={ignoreRest}
  onclickcapture={ignoreRest}
  onclick={leaveBar}
/>

<!-- It is there from the first moment on. As long as it is not clear which page comes, none of the tabs
     is the current one. -->
<Bar tab={current?.tab} />
<div class="page">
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
    /* This is enough for a puzzle. */
    --puzzle: 7.5rem;
    --around: calc(var(--taken) + var(--puzzle));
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
      --puzzle: 9rem;
    }
  }

  /* Where it is as narrow as on a phone, what the player can ask for has a row of its own. */
  @media (height < 37.5rem), (width < 26rem) {
    .page {
      --puzzle: 11.75rem;
    }
  }

  /* The test has a row of its own at the bottom. What stands around the board is always the same
     there, so nothing has to be measured, and the board keeps its size to the last puzzle. */
  .page:has(:global(.test)) {
    --around: calc(var(--taken) + 10.5rem);
  }

  /* The same as above, but it already happens in a higher window. */
  @media (height < 47rem) {
    .page:has(:global(.test)) {
      --around: calc(var(--taken) + 11.5rem);
    }
  }

  /* Pages with the new look have the whole window but for its edges, and divide it themselves. */
  .page:has(:global(.look)) {
    width: auto;
    margin: 0 1rem;
  }

  @media (width < 35rem) {
    .page:has(:global(.look)) {
      margin: 0 0.5rem;
    }
  }

  /* On a phone with large letters, even a single word may be too long. */
  @container (width < 18rem) {
    main {
      hyphens: auto;
      overflow-wrap: break-word;
    }
  }
</style>
