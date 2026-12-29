<script lang="ts" generics="T">
  import { onDestroy, untrack, type Snippet } from 'svelte';
  import { scrollerOf } from '../page';

  interface Props {
    items: readonly T[];
    /** What tells one of them from the others */
    key: (item: T) => string | number;
    row: Snippet<[item: T, i: number]>;
    /**
     * What it takes before some of the rows can show. All of these appear at once then: with every
     * single one, browsers would draw the others again. Once nobody waits for them any more, the
     * signal says so.
     */
    prepare?: (items: readonly T[], signal: AbortSignal) => Promise<unknown>;
    /**
     * How high each group of rows is as long as it is not there, once that is clear. Whoever keeps
     * this can show the same list again later.
     */
    heights?: readonly (number | undefined)[];
  }

  let { items, key, row, prepare, heights = $bindable() }: Props = $props();

  /** Rows come and go in groups of so many. Thousands of them at once would take a lot of memory. */
  const SIZE = 20;

  /** A group in which somebody has opened something, or in which they are with the keys, stays. */
  const IN_USE = ':has(:focus, [aria-expanded=true])';

  const count = $derived(Math.ceil(items.length / SIZE));
  const itemsOf = (g: number) => items.slice(g * SIZE, (g + 1) * SIZE);
  const prepareGroup = (g: number, signal: AbortSignal) => prepare?.(itemsOf(g), signal);

  /** All of them by their heights. At first, there is only one, until it is clear how high it is. */
  const groups = $derived(Array.from({ length: heights ? count : 1 }, (_, g) => heights?.[g]));

  /** Until somebody gets close to the other groups, their rows are as high as those of the first. */
  const guess = (first: number) =>
    Array.from({ length: count }, (_, g) =>
      g > 0 ? (first / SIZE) * itemsOf(g).length : undefined,
    );

  /**
   * Lets the rows of a group go when they are further above or below what one can see than that is
   * high, and brings them back in time.
   */
  const follow = (g: number) => (group: HTMLElement) => {
    let waiting = new AbortController();
    const scroller = scrollerOf(group);
    const observer = new IntersectionObserver(
      async (changes) => {
        const { isIntersecting: isClose, boundingClientRect: box } = changes.at(-1)!;
        waiting.abort();
        if (!heights) heights = guess(box.height);
        else if (isClose) {
          const { signal } = (waiting = new AbortController());
          await prepareGroup(g, signal);
          if (!signal.aborted) heights = groups.with(g, undefined);
        } else if (!group.matches(IN_USE)) heights = groups.with(g, box.height);
      },
      {
        root: scroller === document.documentElement ? null : scroller,
        rootMargin: '100% 0px',
      },
    );
    observer.observe(group);
    return () => {
      waiting.abort();
      observer.disconnect();
    };
  };

  const left = new AbortController();
  onDestroy(() => left.abort());
  /** Where somebody comes back, what was there before can show at once. */
  const ready = untrack(() => (heights ? undefined : prepareGroup(0, left.signal)));

  /**
   * As long as nobody has clicked anywhere, keys such as End lead to what has the focus, and
   * otherwise to the window. So where that does not scroll, the body gets it.
   */
  function takeKeys(list: HTMLElement) {
    const { body } = document;
    if (scrollerOf(list) !== body) return;
    body.tabIndex = -1;
    if (document.activeElement === body) body.focus();
    return () => body.removeAttribute('tabindex');
  }
</script>

{#await ready then}
  <!-- Whoever has the list read out hears how many there are, although most of them are not here. -->
  <div role="list" class="long-list" {@attach takeKeys}>
    {#each groups as height, g (g)}
      {const from = g * SIZE}
      <div style:height={height === undefined ? undefined : `${height}px`} {@attach follow(g)}>
        {#if height === undefined}
          {#each itemsOf(g) as item, i (key(item))}
            <div role="listitem" aria-setsize={items.length} aria-posinset={from + i + 1}>
              {@render row(item, from + i)}
            </div>
          {/each}
        {/if}
      </div>
    {/each}
  </div>
{/await}

<style>
  .long-list {
    margin: 0.5rem 0;
  }

  /* WebKit keeps three windows of a long page drawn, each of them as wide as the window. In a large
     one of the Mac app, that alone takes 70 MB. Of what scrolls within the window, it only keeps a
     little more than one can see, and nothing beside a layer of its own. So where a page consists of
     this list and there is a mouse, the body scrolls and not the window. A finger needs the window:
     the browser hides its bars then, and on an iPhone, a tap at the top leads back there. */
  @media (pointer: fine) {
    :global(:root:has(main > .long-list)) {
      overflow: hidden;
    }

    :global(:root:has(main > .long-list) body) {
      height: 100dvh;
      overflow-y: auto;
      outline: none;
    }

    :global(:root:has(main > .long-list) .page) {
      will-change: transform;
    }
  }
</style>
