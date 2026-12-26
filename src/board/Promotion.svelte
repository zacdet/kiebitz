<script lang="ts">
  import type { Color, Role, Square } from 'chessops/types';
  import { squareFile, squareRank } from 'chessops/util';

  interface Props {
    /** Where the pawn stands. */
    square: Square;
    color: Color;
    orientation: Color;
    onchoose: (role: Role) => void;
    oncancel: () => void;
  }

  let { square, color, orientation, onchoose, oncancel }: Props = $props();

  const choices = [
    { role: 'queen', label: 'Queen' },
    { role: 'knight', label: 'Knight' },
    { role: 'rook', label: 'Rook' },
    { role: 'bishop', label: 'Bishop' },
  ] as const;

  // The choices start on the pawn's square and run towards the middle of the board.
  const column = $derived(orientation === 'white' ? squareFile(square) : 7 - squareFile(square));
  const atTop = $derived(squareRank(square) === (orientation === 'white' ? 7 : 0));

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') oncancel();
  }
</script>

<svelte:window {onkeydown} />

<!-- The class cg-wrap brings the pictures of the pieces. -->
<div class="promotion cg-wrap" role="dialog" aria-label="Promote to">
  <button class="cancel" aria-label="Cancel" onclick={oncancel}></button>
  {#each choices as { role, label }, i (role)}
    <button
      class="choice"
      aria-label={label}
      title={label}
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

  button {
    margin: 0;
    padding: 0;
    border: 0;
  }

  .cancel {
    grid-area: 1 / 1 / -1 / -1;
    background: rgb(0 0 0 / 50%);
  }

  .choice {
    position: relative;
  }

  .choice piece {
    width: 100%;
    height: 100%;
  }
</style>
