<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';

  interface Props {
    items: readonly T[];
    /** What tells one of them from the others */
    key: (item: T) => string | number;
    row: Snippet<[item: T, i: number]>;
    /**
     * How high each group of rows is as long as it is not there, for as many as somebody has got to.
     * Whoever keeps this can show the same list again later.
     */
    heights?: readonly (number | undefined)[];
  }

  let { items, key, row, heights = $bindable([undefined]) }: Props = $props();

  /**
   * Rows come and go in groups of so many. In a large window, a long page takes a lot of memory,
   * even where nobody looks at it.
   */
  const SIZE = 20;

  /** A group in which somebody has opened something, or in which they are with the keys, stays. */
  const IN_USE = ':has(:focus, [aria-expanded=true])';

  /**
   * Lets the rows of a group go when they are further above or below the window than that is high,
   * and brings them back in time.
   */
  const follow = (g: number, hasNext: boolean) => (group: HTMLElement) => {
    const observer = new IntersectionObserver(
      (changes) => {
        const { isIntersecting: isClose, boundingClientRect: box } = changes.at(-1)!;
        if (isClose || !group.matches(IN_USE))
          heights = heights.with(g, isClose ? undefined : box.height);
        // Until somebody gets close to the next one, it is as high as this one.
        if (isClose && hasNext && g === heights.length - 1) heights = [...heights, box.height];
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(group);
    return () => observer.disconnect();
  };
</script>

<!-- Whoever has the list read out hears how many there are, although most of them are not here. -->
<div role="list">
  {#each heights as height, g (g)}
    {const from = g * SIZE}
    <div
      style:height={height === undefined ? undefined : `${height}px`}
      {@attach follow(g, from + SIZE < items.length)}
    >
      {#if height === undefined}
        {#each items.slice(from, from + SIZE) as item, i (key(item))}
          <div role="listitem" aria-setsize={items.length} aria-posinset={from + i + 1}>
            {@render row(item, from + i)}
          </div>
        {/each}
      {/if}
    </div>
  {/each}
</div>

<style>
  [role='list'] {
    margin: 0.5rem 0;
  }
</style>
