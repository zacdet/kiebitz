<!-- A board and its text. The text stands below the board or at the right of it, whichever leaves more
     room to the board. Whatever the text says, the board keeps its size: `below` is all that counts. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /**
     * How much height the text gets where it is below the board, in rem: in a wide window, in a narrow
     * one, whose tabs are at the bottom, and on a phone. For a finger, it is a little more. Longer
     * texts make the page scroll, but they never move the board.
     */
    below: { wide: number; narrow: number; phone: number };
    board: Snippet;
    /** What comes last in here can go to the lower end with `margin-top: auto`. */
    text: Snippet;
  }

  let { below, board, text }: Props = $props();
</script>

<div
  class="stage"
  style:--wide="{below.wide}rem"
  style:--narrow="{below.narrow}rem"
  style:--phone="{below.phone}rem"
>
  <div class="picture">{@render board()}</div>
  <div class="text">{@render text()}</div>
</div>

<style>
  .stage {
    --text: calc(var(--wide) * var(--finger));
    --finger: 1;
    --gap: 1.25rem;
    --least: 17.25rem;
    /* A page may have something of its own below all this, and that is how high it is. */
    --height: calc(100dvh - var(--taken) - var(--under, 0rem));
    /* As large as there is room, with the text below it or beside it */
    --most: min(
      100cqi,
      48rem,
      max(
        320px,
        var(--height) - var(--text),
        min(100cqi - var(--gap) - var(--least), var(--height) - 1rem)
      )
    );
    --size: var(--most);
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    column-gap: var(--gap);
  }

  /* This leaves eight squares of whole pixels, see App.svelte. */
  @supports (width: round(down, 1px, 1px)) {
    .stage {
      --size: round(down, var(--most), 8px);
    }
  }

  @media (width < 35rem) {
    .stage {
      --text: calc(var(--narrow) * var(--finger));
    }
  }

  @media (width < 28rem) {
    .stage {
      --text: calc(var(--phone) * var(--finger));
    }
  }

  /* So low that the board has its smallest size in any case. Then the text is as narrow as on a phone, or
     beside the board. */
  @media (width >= 35rem) and (height < 31rem) {
    .stage {
      --text: calc(var(--phone) * var(--finger));
    }
  }

  @media (pointer: coarse) {
    .stage {
      --finger: 1.15;
    }
  }

  .picture {
    /* The board fills this. */
    --board: 100%;
    --beside: 0px;
    flex: 0 0 var(--size);
    width: var(--size);
  }

  /* Below the board, it is as wide as that. Beside it, it takes what is left, up to a width at which
     lines are still easy to read. `--lack` is how much is missing for that place beside the board, and
     the large factor makes it tell one from the other. */
  .text {
    display: flex;
    flex: 1 1 var(--least);
    flex-direction: column;
    box-sizing: border-box;
    min-width: 0;
    min-height: var(--text);
    --lack: calc(var(--least) + var(--gap) - (100cqi - var(--size)));
    max-width: max(min(var(--size), var(--lack) * 9999), min(22.5rem, (1px - var(--lack)) * 9999));
  }
</style>
