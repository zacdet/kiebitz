<script lang="ts">
  import Bar from './frame/Bar.svelte';
  import { language } from './i18n/language.svelte';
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
    visited.push(address);
    address = location.hash;
    beginPage();
  }
</script>

<svelte:window
  onhashchange={changePage}
  onmousedowncapture={ignoreRest}
  onclickcapture={ignoreRest}
/>

<!-- It is there from the first moment on. As long as it is not clear which page comes, none of the tabs
     is the current one. -->
<Bar tab={current?.tab} />
<div class="page" {@attach current === pages['#start'] && fit}>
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
    /* This is enough for a puzzle. What the start page needs is measured. */
    --puzzle: 7.5rem;
    --around: calc(var(--taken) + max(var(--puzzle), var(--measured, 0px)));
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

  /* On a phone with large letters, even a single word may be too long. */
  @container (width < 18rem) {
    main {
      hyphens: auto;
      overflow-wrap: break-word;
    }
  }
</style>
