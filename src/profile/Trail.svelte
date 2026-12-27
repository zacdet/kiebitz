<script lang="ts">
  import { range, textOf, type Estimate } from '../rating/rating';
  import { at } from '../rating/Scale.svelte';

  interface Props {
    /** The rating after every round, from the first one to today. */
    history: Estimate[];
    /** What the end is called where it begins. */
    start: string;
  }

  let { history, start }: Props = $props();

  /** From the bottom up to where the pawn stands today, on the same scale. */
  const rounds = $derived(
    history.map((estimate, i) => ({
      y: 100 - (100 * i) / (history.length - 1),
      weakest: at(estimate.rating - range(estimate)),
      likely: at(estimate.rating),
      strongest: at(estimate.rating + range(estimate)),
    })),
  );
  const line = $derived(rounds.map(({ likely, y }) => `${likely},${y}`));
  const edge = $derived([
    ...rounds.map(({ weakest, y }) => `${weakest},${y}`),
    ...rounds.map(({ strongest, y }) => `${strongest},${y}`).reverse(),
  ]);

  /** In the corner where the trail does not begin */
  const side = $derived(rounds[0]!.weakest > 12.5 ? 'left' : 'right');
</script>

<!-- The way the pawn has come: three more ranks below the one it stands on -->
<div class="trail" role="img" aria-label="{start}: {textOf(history[0]!)}">
  <svg viewBox="0 0 100 100" preserveAspectRatio="none">
    <polygon points={edge.join(' ')} />
    <polyline points={line.join(' ')} />
  </svg>
  <span class={side}>{start}</span>
</div>

<style>
  .trail {
    position: relative;
    aspect-ratio: 8 / 3;
    container-type: inline-size;
    background: url('../board/squares.svg') 0 100% / 25% calc(200% / 3);
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* The colour of the range above */
  polygon {
    fill: rgb(155 199 0 / 41%);
  }

  /* As dark as the edge of the pawn, in light and in dark surroundings */
  polyline {
    fill: none;
    stroke: #000;
    stroke-width: 2;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  /* It looks like the numbers on the rank above. */
  span {
    position: absolute;
    bottom: 0;
    padding: 0 0.3em;
    font:
      600 clamp(0.5625rem, 2cqw, 0.8125rem) / 1.4 system-ui,
      sans-serif;
  }

  .left {
    left: 0;
    color: #f0d9b5;
  }

  .right {
    right: 0;
    color: #b58863;
  }
</style>
