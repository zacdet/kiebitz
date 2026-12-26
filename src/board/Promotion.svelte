<script lang="ts">
  import type { Color, Role, Square } from 'chessops/types';
  import { squareFile, squareRank } from 'chessops/util';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';

  interface Props {
    /** Where the pawn stands. */
    square: Square;
    color: Color;
    orientation: Color;
    onchoose: (role: Role) => void;
    oncancel: () => void;
  }

  let { square, color, orientation, onchoose, oncancel }: Props = $props();

  const t = $derived(texts({ de, en }));

  const roles = ['queen', 'knight', 'rook', 'bishop'] as const;

  // The choices start on the pawn's square and run towards the middle of the board.
  const column = $derived(orientation === 'white' ? squareFile(square) : 7 - squareFile(square));
  const atTop = $derived(squareRank(square) === (orientation === 'white' ? 7 : 0));

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') oncancel();
  }
</script>

<svelte:window {onkeydown} />

<!-- The class cg-wrap brings the pictures of the pieces. -->
<div class="promotion cg-wrap" role="dialog" aria-label={t.promote}>
  <button class="cancel" aria-label={t.cancel} onclick={oncancel}></button>
  {#each roles as role, i (role)}
    <button
      class="choice"
      aria-label={t[role]}
      title={t[role]}
      style:grid-column={column + 1}
      style:grid-row={atTop ? i + 1 : 8 - i}
      onclick={() => onchoose(role)}
    >
      <piece class="{color} {role}"></piece>
    </button>
  {/each}
</div>

<style>
  .promotion {
    position: absolute;
    inset: 0;
    z-index: 12;
    display: grid;
    grid-template: repeat(8, 1fr) / repeat(8, 1fr);
  }

  /* What follows looks the same in the light and in the dark, so the ring around the focus has to
     as well: white on the darkened board, on the pieces the green from the light. */
  .cancel,
  .cancel:hover {
    --focus: #fff;
    grid-area: 1 / 1 / -1 / -1;
    border-radius: 0;
    background: rgb(0 0 0 / 50%);
  }

  .choice {
    --focus: #2d6a33;
    position: relative;
    margin: 0;
    background: #e9e9e8;
  }

  .choice:hover,
  .choice:focus-visible {
    background: #a9cf8f;
  }

  .choice piece {
    width: 100%;
    height: 100%;
  }
</style>
