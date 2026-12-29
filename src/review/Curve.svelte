<script lang="ts">
  import type { Color } from 'chessops/types';
  import { forSide } from '../engine/chance';
  import { drawCurve, xOf } from './curve';
  import type { Phase } from './phases';
  import type { Review } from './review';

  interface Props {
    review: Pick<Review, 'chances' | 'phases'>;
    /** Whoever this is about stands better the higher the curve is. */
    side: Color;
    /** What it shows, for whoever cannot see it. */
    description: string;
    /** What the phases are called. */
    names: Record<Phase, string>;
    /** After how many half-moves the board is. */
    at?: number;
    /** After how many half-moves the position is that the mouse points to. */
    pointed?: number;
  }

  let { review, side, description, names, at, pointed }: Props = $props();

  const { stretches, phases } = $derived(drawCurve(review.chances, side, review.phases));

  const last = $derived(review.chances.length - 1);
  const places = $derived(
    [
      { kind: 'pointed', ply: pointed },
      { kind: 'here', ply: at },
    ].flatMap(({ kind, ply }) => {
      if (ply === undefined) return [];
      const chance = review.chances[ply];
      const top = chance === undefined ? undefined : 100 - forSide(side, chance);
      return [{ kind, left: xOf(ply, last), top }];
    }),
  );
</script>

<div class="curve">
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={description}>
    <path class="equal" d="M0 50h100" />
    {#each stretches as points}
      {const line = $derived(points.map(({ x, y }) => `${x} ${y}`).join('L'))}
      <path class="below" d="M{points[0]!.x} 100L{line}V100" />
      <path class="line" d="M{line}{points.length > 1 ? '' : 'h0'}" />
    {/each}
    {#each phases.slice(1) as { phase, from } (phase)}
      <path class="border" d="M{from} 0v100" />
    {/each}
  </svg>
  {#each places as { kind, left, top } (kind)}
    <div class={kind} style:left="{left}%">
      {#if top !== undefined}<i style:top="{top}%"></i>{/if}
    </div>
  {/each}
</div>
<!-- The description says the same. -->
<div class="names" aria-hidden="true">
  {#each phases as { phase, from, to } (phase)}
    <div style:left="{from}%" style:width="{to - from}%">
      <span class={phase}>{names[phase]}</span>
    </div>
  {/each}
</div>

<style>
  .curve {
    position: relative;
    height: var(--curve, 6rem);
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
    /* At the very top and at the very bottom, half of the line would be missing. */
    overflow: visible;
  }

  /* All of these keep their width, however wide the curve is. */
  path {
    fill: none;
    stroke: var(--pale);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .equal {
    opacity: 0.5;
  }

  .below {
    fill: var(--press);
    stroke: none;
  }

  /* Where a system replaces the colours, this is one of its own. */
  .line {
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  /* Where the board is, and where the mouse is: a line with a dot where it meets the curve */
  .here,
  .pointed {
    position: absolute;
    inset-block: 0;
    border-left: 2px solid;
    margin-left: -1px;
  }

  .pointed {
    border-left: 1px solid var(--quiet);
    margin-left: -0.5px;
  }

  /* Made of nothing but its edge, because some systems take all grounds away. */
  i {
    position: absolute;
    left: -6px;
    border: 5px solid;
    border-radius: 50%;
    margin-top: -5px;
    box-shadow: 0 0 0 2px var(--ground);
  }

  .pointed i {
    left: -5.5px;
    width: 6px;
    height: 6px;
    border-width: 2px;
    background: var(--ground);
  }

  .names {
    position: relative;
    height: 1.4em;
    margin-top: 0.125rem;
    font-size: 0.75rem;
    color: var(--quiet);
  }

  .names div {
    position: absolute;
    container-type: inline-size;
  }

  /* A phase may be so short that there is no room for its name. That of the middlegame is longer. */
  @container (width < 5em) {
    span {
      display: none;
    }
  }

  @container (width < 6em) {
    .middlegame {
      display: none;
    }
  }
</style>
