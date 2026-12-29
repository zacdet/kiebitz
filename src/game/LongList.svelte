<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';

  interface Props {
    items: readonly T[];
    /** What tells one of them from the others */
    key: (item: T) => string | number;
    row: Snippet<[item: T, i: number]>;
  }

  let { items, key, row }: Props = $props();

  /**
   * So many of them have a row. In a large window, a long page takes a lot of memory, even where
   * nobody looks at it.
   */
  let shown = $state(20);

  /** Doubles the rows as soon as less than a quarter of them is left below the window. */
  function goOn(last: HTMLElement) {
    const observer = new IntersectionObserver(
      (changes) => {
        if (changes.some(({ isIntersecting }) => isIntersecting)) shown *= 2;
      },
      { rootMargin: `0px 0px ${(shown / 4) * last.offsetHeight}px` },
    );
    observer.observe(last);
    return () => observer.disconnect();
  }
</script>

<ul>
  <!-- Whoever has the list read out hears how many there are, although most of them are not here
       yet. -->
  {#each items.slice(0, shown) as item, i (key(item))}
    <li aria-setsize={items.length} aria-posinset={i + 1} {@attach i === shown - 1 && goOn}>
      {@render row(item, i)}
    </li>
  {/each}
</ul>

<style>
  ul {
    padding: 0;
    margin: 0.5rem 0;
    list-style: none;
  }
</style>
