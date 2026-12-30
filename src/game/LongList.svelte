<script lang="ts" module>
  /** How high a row of a long list is. So much room it takes while it is not there. */
  export interface Heights {
    /** Any of them, until somebody gets close */
    usually: number;
    /** Those of each group, on average. As long as they are there, they need no such room. */
    inGroups: readonly (number | undefined)[];
  }
</script>

<script lang="ts" generics="T">
  import { onDestroy, tick, untrack, type Snippet } from 'svelte';
  import { scrollerOf } from '../page';
  import { isWebsite } from '../platform';
  import { untilSlower } from './flying';

  interface Props {
    items: readonly T[];
    /** What tells one of them from the others */
    key: (item: T) => string | number;
    row: Snippet<[item: T, i: number]>;
    /**
     * What it takes before some of the rows can show. It begins as soon as somebody is slow enough to
     * read them, and then all of these appear at once: with every single one, browsers would draw the
     * others again. Once nobody waits for them any more, the signal says so.
     */
    prepare?: (items: readonly T[], signal: AbortSignal) => Promise<unknown>;
    /** Once that is clear. Whoever keeps this can show the same list again later. */
    heights?: Heights;
    /** It has the new look: all of its rows are in one box. */
    isBox?: boolean;
  }

  let { items, key, row, prepare, heights = $bindable(), isBox = false }: Props = $props();

  /** Rows come and go in groups of so many. Thousands of them at once would take a lot of memory. */
  const SIZE = 20;

  /** A group in which somebody has opened something, or in which they are with the keys, stays. */
  const IN_USE = ':has(:focus, [aria-expanded=true])';

  const count = $derived(Math.ceil(items.length / SIZE));
  const itemsOf = (g: number) => items.slice(g * SIZE, (g + 1) * SIZE);
  const heightIn = (g: number, { height }: DOMRectReadOnly) => height / itemsOf(g).length;
  const prepareGroup = (g: number, signal: AbortSignal) => prepare?.(itemsOf(g), signal);

  /**
   * All of them by the heights of their rows. The last one may still get more of these. At first,
   * there is only one group, until it is clear how high its rows are.
   */
  const groups = $derived.by(() => {
    if (!heights) return [undefined];
    const { usually, inGroups } = heights;
    return Array.from({ length: count }, (_, g) => (g < inGroups.length ? inGroups[g] : usually));
  });

  /**
   * Lets the rows of a group go when they are further above or below what one can see than that is
   * high, and brings them back in time.
   */
  const follow = (g: number) => (group: HTMLElement) => {
    untrack(() => {
      // Before anybody sees the first group, all others get their room.
      heights ??= { usually: heightIn(g, group.getBoundingClientRect()), inGroups: [undefined] };
    });
    let waiting = new AbortController();
    const scroller = scrollerOf(group);
    const observer = new IntersectionObserver(
      async (changes) => {
        const { isIntersecting: isClose, boundingClientRect: box } = changes.at(-1)!;
        waiting.abort();
        const setHeight = (height?: number) =>
          (heights = { ...heights!, inGroups: groups.with(g, height) });
        if (isClose) {
          const { signal } = (waiting = new AbortController());
          if (prepare) await untilSlower(scroller, signal);
          // By now, the whole list may be gone, and what it takes to prepare more of it as well.
          if (signal.aborted) return;
          await prepareGroup(g, signal);
          if (signal.aborted) return;
          // If its rows are higher than usual, whoever has gone to the last one would lose sight of it.
          const { scrollTop, scrollHeight, clientHeight } = scroller;
          const isAtEnd = scrollTop > 0 && scrollTop + clientHeight > scrollHeight - 2;
          setHeight();
          if (!isAtEnd) return;
          await tick();
          scroller.scrollTop = scroller.scrollHeight;
        } else if (!group.matches(IN_USE)) setHeight(heightIn(g, box));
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
   * Where the body scrolls instead of the window, it begins at its top. Browsers remember how far
   * down it was when the last list went away. And as long as nobody has clicked anywhere, keys such
   * as End lead to what has the focus, and otherwise to the window. So it gets that as well.
   */
  function beginBody(list: HTMLElement) {
    const { body } = document;
    if (scrollerOf(list) !== body) return;
    body.scrollTop = 0;
    body.tabIndex = -1;
    if (document.activeElement === body) body.focus();
    return () => body.removeAttribute('tabindex');
  }
</script>

{#await ready then}
  <!-- Whoever has the list read out hears how many there are, although most of them are not here. -->
  <div
    role="list"
    class={{ 'long-list': true, 'on-mac': !isWebsite, look: isBox }}
    {@attach beginBody}
  >
    {#each groups as height, g (g)}
      {const from = g * SIZE}
      {const those = $derived(itemsOf(g))}
      <div style:height={height && `${height * those.length}px`} {@attach follow(g)}>
        {#if height === undefined}
          {#each those as item, i (key(item))}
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

  /* As in `Box.svelte`. This has to be a child of the page itself, see below, so it cannot be in one. */
  .look {
    max-width: 38.5rem;
    margin: 0.875rem auto 1.75rem;
    border-radius: 0.75rem;
    background: var(--box);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  @media (forced-colors: active) {
    .look {
      outline: 1px solid;
    }
  }

  /* Nobody sees this, but once somebody has gone past 1,000 rows, the page needs about 12 MB less. It
     seems that WebKit keeps how it has shaped short texts, also after their rows are gone. By its
     source, it does not do so with extra space between the letters. The rows need it themselves:
     those that are buttons do not inherit it. On the website, the font may join letters such as “fi”,
     and any space at all would part them. The font of a Mac does not join them. */
  .on-mac :global(.row) {
    letter-spacing: 0.001px;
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
      height: calc(100dvh - var(--tabs));
      overflow-y: auto;
      scroll-padding-top: var(--header);
      outline: none;
    }

    /* The page stays where it is when the keyboard gets to the bar. `Bar.svelte` sees to that, but in
       WebKit only where the window itself scrolls. */
    :global(:root:has(main > .long-list):has(header :focus) body) {
      scroll-padding-top: 0;
    }

    :global(:root:has(main > .long-list) .page) {
      will-change: transform;
    }
  }
</style>
