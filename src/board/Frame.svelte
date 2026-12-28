<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.brown.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';

  interface Props {
    /** Puts the board of Chessground into its place. */
    mount: Attachment<HTMLElement>;
    /** What lies on top of the board. */
    children?: Snippet;
  }

  let { mount, children }: Props = $props();
</script>

<!-- Every board looks like this, whatever one can do on it. -->
<div class="frame">
  <div class="board" {@attach mount}></div>
  {@render children?.()}
</div>

<style>
  /* The page may be wider than the height of the window allows the board to be. A system that
     replaces the colours of all pages leaves pictures alone, and the board is one. */
  .frame {
    position: relative;
    max-width: var(--board);
    margin: auto;
    forced-color-adjust: none;
  }

  .board {
    aspect-ratio: 1;
    container-type: inline-size;
  }

  /* Left to itself, the board stays up to 7 pixels short of its frame to get squares of whole dots
     on the screen, and what stands above and below it sticks out. Here it fills the frame. A page
     gets squares of whole pixels by giving it a width that can be divided by 8. */
  .board :global(cg-container) {
    width: 100% !important;
    height: 100% !important;
  }

  /* The brown of Lichess. The board package comes with a greyer one. */
  .board :global(cg-board) {
    background: url('./squares.svg') 0 0 / 25% 25%;
  }

  /* The layers for drawings are as large as the board. Even while one is empty, the browser keeps a
     picture of it in memory. */
  .board :global(cg-container > svg:not(:has(g > *))),
  .board :global(cg-auto-pieces:empty) {
    display: none;
  }

  /* The coordinates go into the corners of the squares along the right and the lower edge. */
  .board :global(coords) {
    font:
      600 clamp(0.5625rem, 2cqw, 0.8125rem) / 1.4 system-ui,
      sans-serif;
    opacity: 1;
  }

  .board :global(coords.ranks) {
    inset: 0 0.2em auto auto;
    width: auto;
  }

  .board :global(coords.files) {
    inset: auto auto 0 0;
    height: auto;
    text-align: left;
    text-transform: none;
  }

  .board :global(coords coord) {
    flex: 1 1 0;
    transform: none;
  }

  .board :global(coords.files coord) {
    padding-left: 0.3em;
  }
</style>
