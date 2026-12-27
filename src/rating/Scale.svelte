<script lang="ts">
  import Piece from '../board/Piece.svelte';
  import { range, type Estimate } from './rating';
  import { placeOn, SQUARE } from './scale';

  interface Props {
    estimate: Estimate;
    /** The rating where it begins, which is the same for everything that is compared on a page. */
    start: number;
    /** Whether it is a pawn on a rank of the board, and not only a dot on a line. */
    board?: boolean;
  }

  let { estimate, start, board = false }: Props = $props();

  const left = $derived(placeOn(start, estimate.rating - range(estimate)));
  const right = $derived(placeOn(start, estimate.rating + range(estimate)));
</script>

<div class={board ? 'rank' : 'line'}>
  {#if estimate.count > 0}
    <div class="range" style:left="{left}%" style:right="{100 - right}%"></div>
  {/if}
  {#if board}
    {#each { length: 8 }, i}<span>{start + i * SQUARE}</span>{/each}
  {/if}
  {#if estimate.count > 0}
    <div class="place" style:--at="{placeOn(start, estimate.rating)}%">
      {#if board}<Piece color="white" role="pawn" />{/if}
    </div>
  {/if}
</div>

<style>
  .rank,
  .line {
    position: relative;
  }

  .range,
  .place {
    position: absolute;
    inset-block: 0;
  }

  .rank {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    align-items: end;
    aspect-ratio: 8;
    container-type: inline-size;
    background: url('../board/squares.svg') 0 0 / 25% 200%;
  }

  .rank .range {
    background: var(--range);
  }

  span {
    position: relative;
    padding-left: 0.3em;
    font: var(--in-square);
    color: var(--light-square);
  }

  span:nth-of-type(odd) {
    color: var(--dark-square);
  }

  .rank .place {
    left: clamp(0%, var(--at) - 6.25%, 87.5%);
    width: 12.5%;
  }

  .line {
    height: 0.75rem;
  }

  .line::before {
    content: '';
    position: absolute;
    inset: calc(50% - 1px) 0;
    background: var(--press);
  }

  .line .range {
    inset-block: 0.25rem;
    border-radius: 0.125rem;
    background: var(--quiet);
    opacity: 0.45;
  }

  .line .place {
    left: clamp(0%, var(--at) - 0.375rem, 100% - 0.75rem);
    width: 0.75rem;
    border-radius: 50%;
    background: var(--ink);
    box-shadow: 0 0 0 2px var(--ground);
  }
</style>
