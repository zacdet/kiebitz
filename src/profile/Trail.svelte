<script lang="ts">
  import de from '../i18n/de/profile';
  import en from '../i18n/en/profile';
  import { texts } from '../i18n/language.svelte';
  import { range, textOf, type Estimate } from '../rating/rating';
  import { placeOn } from '../rating/scale';

  interface Props {
    /** The rating after every round, from the first one to today. It takes two to have a trail. */
    trail: Estimate[];
    /** Where the scale begins on which the pawn stands. */
    start: number;
  }

  let { trail, start }: Props = $props();

  const t = $derived(texts({ de, en }));

  /** From the bottom up to where the pawn stands today. */
  const rounds = $derived(
    trail.map((estimate, i) => ({
      y: 100 - (100 * i) / (trail.length - 1),
      weakest: placeOn(start, estimate.rating - range(estimate)),
      likely: placeOn(start, estimate.rating),
      strongest: placeOn(start, estimate.rating + range(estimate)),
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
<div class="trail" role="img" aria-label="{t.start}: {textOf(trail[0]!)}">
  <svg viewBox="0 0 100 100" preserveAspectRatio="none">
    <polygon points={edge.join(' ')} />
    <polyline points={line.join(' ')} />
  </svg>
  <span class={side}>{t.start}</span>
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

  polygon {
    fill: var(--range);
  }

  /* As dark as the edge of the pawn, in light and in dark surroundings */
  polyline {
    fill: none;
    stroke: #000;
    stroke-width: 2;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  span {
    position: absolute;
    bottom: 0;
    padding: 0 0.3em;
    font: var(--in-square);
  }

  .left {
    left: 0;
    color: var(--light-square);
  }

  .right {
    right: 0;
    color: var(--dark-square);
  }
</style>
