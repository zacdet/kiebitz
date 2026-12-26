<script lang="ts">
  import '@lichess-org/chessground/assets/chessground.cburnett.css';
  import { range, type Estimate } from './rating';

  interface Props {
    estimate: Estimate;
    /** Whether it is a pawn on a rank of the board, and not only a dot on a line. */
    board?: boolean;
  }

  let { estimate, board = false }: Props = $props();

  /** The ratings where the eight squares begin. */
  const squares = [600, 800, 1000, 1200, 1400, 1600, 1800, 2000];

  /** Where a rating is, in percent of the width. Whoever is off the scale stands at its end. */
  const at = (rating: number) => Math.max(0, Math.min(100, ((rating - 600) / 1600) * 100));

  const left = $derived(at(estimate.rating - range(estimate)));
  const right = $derived(at(estimate.rating + range(estimate)));
</script>

<div class={board ? 'rank' : 'line'}>
  {#if estimate.count > 0}
    <div class="range" style:left="{left}%" style:right="{100 - right}%"></div>
  {/if}
  {#if board}
    {#each squares as rating (rating)}<span>{rating}</span>{/each}
  {/if}
  {#if estimate.count > 0}
    <div class={['place', { 'cg-wrap': board }]} style:--at="{at(estimate.rating)}%">
      {#if board}<piece class="white pawn"></piece>{/if}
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

  /* The colour of the last move on the board */
  .rank .range {
    background: rgb(155 199 0 / 41%);
  }

  /* These look like the coordinates on the board. */
  span {
    position: relative;
    padding-left: 0.3em;
    font:
      600 clamp(0.5625rem, 2cqw, 0.8125rem) / 1.4 system-ui,
      sans-serif;
    color: #f0d9b5;
  }

  span:nth-of-type(odd) {
    color: #b58863;
  }

  .rank .place {
    left: clamp(0%, var(--at) - 6.25%, 87.5%);
    width: 12.5%;
  }

  piece {
    width: 100%;
    height: 100%;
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
