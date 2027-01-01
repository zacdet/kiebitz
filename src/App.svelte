<script lang="ts">
  import Bar from './frame/Bar.svelte';
  import { language } from './i18n/language.svelte';
  import { letGo, pressMain } from './parts/main-button';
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
  onclick={letGo}
  onkeydown={pressMain}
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
  /* Every page has the whole window but for its edges, and divides it itself. Where the tabs have only
     just gone up, the board needs a little of them. */
  .page {
    margin: 0 clamp(0.5rem, 50vw - 17.75rem, 1rem);
    container-type: inline-size;
  }

  @media (width < 35rem) {
    .page {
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
