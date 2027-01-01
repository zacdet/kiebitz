<!-- A board, what belongs to it, and a list. All of it fits into the window, and only the list scrolls.
     The tools stand below the board, and the list at its right. In a wide window, both are at the right,
     in a high one side by side below the board, and in a narrow one below each other. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    board: Snippet;
    /** A narrow strip at the right edge of the board, as high as that */
    bar?: Snippet;
    /** What always stays in sight, such as the steps */
    tools?: Snippet;
    /** It scrolls on its own. For whatever is in it, the `offsetParent` is what scrolls. */
    list?: Snippet;
    /**
     * There is more than fits into a narrow window. There, the whole page scrolls, and the board stays
     * in sight below the bar at the top. So does whatever takes `--stays` for its `position`, and a
     * `top` that is as high as the board.
     */
    isLong?: boolean;
    /**
     * With a finger, the list has too much in it for a narrow column. So it stands below the tools
     * there as well, as on a phone.
     */
    isWide?: boolean;
  }

  let { board, bar, tools, list, isLong = false, isWide = false }: Props = $props();
</script>

<div class={{ stage: true, barred: bar, long: isLong, wide: isWide }}>
  <div class="picture">
    <div class="board">{@render board()}</div>
    {#if bar}<div class="bar">{@render bar()}</div>{/if}
  </div>
  <div class="rest">
    <div class="tools">{@render tools?.()}</div>
    <div class="list">{@render list?.()}</div>
  </div>
</div>

<style>
  .stage {
    --bar: 0px;
    --gap: 1.25rem;
    /* So much height the tools and the list get below the board */
    --below: 14rem;
    --height: calc(100dvh - var(--taken));
    --most: min(100cqi - var(--bar), 48rem, max(320px, var(--height) - var(--below)));
    --size: var(--most);
    display: grid;
    grid-template: auto minmax(min-content, 1fr) / minmax(0, 1fr);
    min-height: var(--height);
  }

  .barred {
    --bar: 1rem;
  }

  /* This leaves eight squares of whole pixels. Browsers that cannot round must not even see it: for
     them, a width with a variable in it would be none at all, and not the one from above. */
  @supports (width: round(down, 1px, 1px)) {
    .stage {
      --size: round(down, var(--most), 8px);
    }
  }

  .picture {
    display: flex;
    /* Otherwise the bar beside the board would get as high as the row. */
    align-self: start;
    justify-self: center;
    width: calc(var(--size) + var(--bar));
  }

  .board {
    /* The board fills this. */
    --board: 100%;
    flex: 0 0 var(--size);
    width: var(--size);
  }

  .bar {
    position: relative;
    flex: 0 0 var(--bar);
  }

  /* Side by side, both are together as wide as the board, but no narrower than their texts need. */
  .rest {
    display: grid;
    grid-template: minmax(5rem, 1fr) / minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.5rem 1.25rem;
    justify-self: center;
    width: min(100%, max(var(--size) + var(--bar), 28rem));
    padding: 0.5rem 0;
  }

  .tools,
  .list {
    min-width: 0;
  }

  /* However long it is, it never makes the page any higher. */
  .list {
    position: relative;
    min-height: 4rem;
    overflow-y: auto;
    contain: size;
  }

  @media (width < 35rem) {
    .stage {
      --below: 12.25rem;
    }

    .rest {
      grid-template: auto minmax(4rem, 1fr) / minmax(0, 1fr);
      justify-self: stretch;
      width: auto;
    }
  }

  /* Two columns as wide as the board would be too narrow for so much. The tools get as much as on a
     phone. */
  @media (width >= 35rem) and (width < 44rem) {
    .long .rest {
      grid-template-columns: minmax(0, 21.5rem) minmax(0, 1fr);
      width: 100%;
    }
  }

  @media (width >= 35rem) and (width < 44rem) and (pointer: coarse) {
    .wide:not(.long) .rest {
      grid-template: auto minmax(5rem, 1fr) / minmax(0, 1fr);
    }
  }

  /* In a narrow window, six pieces side by side are only wide enough for a finger with this. */
  @media (pointer: coarse) {
    .stage {
      --gap: 1rem;
    }
  }

  /* Whatever a finger has to hit is higher, and the board is not to become smaller for it. */
  @media (width < 44rem) and (pointer: coarse) {
    .rest {
      row-gap: 0.25rem;
      padding-block: 0.25rem;
    }
  }

  /* No part of a grid could stay while its own row leaves. */
  @media (width < 35rem) {
    .long {
      /* What is in the list has no height to fill any more. */
      --picture: 1;
      --grows: none;
      --edge: 0.5rem;
      display: flex;
      flex-direction: column;
    }

    .long .picture {
      align-self: stretch;
      justify-content: center;
      width: auto;
      background: var(--ground);
    }

    .long :is(.rest, .tools, .list) {
      display: contents;
    }
  }

  /* In a lower window, nothing else would be left. */
  @media (width < 35rem) and (max-aspect-ratio: 4/5) {
    .long {
      --stays: sticky;
    }

    .long .picture {
      position: sticky;
      z-index: 2;
      top: var(--header);
    }
  }

  /* As high as wide: the board gets no larger with the list below it, and the list much higher here. */
  /* `src/analysis/room.ts` goes by where this begins. */
  @media (width >= 41rem) and (min-aspect-ratio: 101/100) and (not (min-aspect-ratio: 53/50)) {
    .stage {
      --least: 16rem;
      --most: min(
        100cqi - var(--bar) - var(--gap) - var(--least),
        48rem,
        max(320px, var(--height) - var(--below))
      );
      grid-template: auto minmax(min-content, 1fr) / calc(var(--size) + var(--bar)) minmax(
          var(--least),
          30rem
        );
      column-gap: var(--gap);
      justify-content: center;
    }

    .rest {
      display: contents;
    }

    .tools {
      padding: 0.5rem 0;
    }

    .list {
      grid-area: 1 / 2 / 3;
      margin-bottom: 0.5rem;
    }
  }

  /* From here on, the board gets larger with everything else beside it. */
  @media (width >= 41rem) and (min-aspect-ratio: 53/50) {
    .stage {
      --least: 17.25rem;
      --most: min(
        100cqi - var(--bar) - var(--gap) - var(--least),
        48rem,
        max(320px, var(--height) - 1rem)
      );
      grid-template: minmax(min-content, 1fr) / calc(var(--size) + var(--bar)) minmax(
          var(--least),
          30rem
        );
      column-gap: var(--gap);
      justify-content: center;
      min-height: calc(var(--size) + 1rem);
    }

    .rest {
      grid-template: auto minmax(5rem, 1fr) / minmax(0, 1fr);
      justify-self: stretch;
      width: auto;
      padding: 0;
      margin-bottom: 1rem;
    }
  }
</style>
