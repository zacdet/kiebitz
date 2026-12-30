<script lang="ts">
  import deRating from '../i18n/de/rating';
  import de from '../i18n/de/session';
  import enRating from '../i18n/en/rating';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import { hasNumber } from '../rating/rating';
  import { scaleFor } from '../rating/scale';
  import Scale from '../rating/Scale.svelte';
  import { textOf } from '../rating/text';
  import type { Outcome } from './played';
  import RoundEnd from './RoundEnd.svelte';

  interface Props {
    outcome: Outcome;
    /** Whether there are results that could not be kept. */
    notKept: boolean;
    /** Begins another round of this kind. There is only one test. */
    onagain?: () => void;
  }

  let { outcome, notKept, onagain }: Props = $props();

  const t = $derived(texts({ de, en }));
  const about = $derived(texts({ de: deRating, en: enRating }));

  const areas = ['tactics', 'calculation', 'endgame', 'strategy'] as const;
  const rows = ['overall', ...areas] as const;

  /** What the round has changed: the difference between two numbers, if the player got to see both. */
  function change(key: (typeof rows)[number]): string {
    const [before, after] = [outcome.before[key], outcome.after[key]];
    if (!hasNumber(before) || !hasNumber(after)) return '';
    const points = Math.round(after.rating) - Math.round(before.rating);
    if (points === 0) return '';
    return points > 0 ? `+${points}` : `−${-points}`;
  }

  /** Whether there is a column for changes. The very first round has nothing to compare with. */
  const hasChanges = $derived(rows.some(change));

  /** The rating decides where every row begins, so that a number has the same place in all of them. */
  const { start, fits } = $derived(scaleFor(outcome.after.overall));
</script>

<RoundEnd done={outcome} {notKept} {onagain} elsewhere={{ address: '#profile', name: t.profile }}>
  <Box ofTerms note={fits ? about.meaning : undefined}>{@render row('overall')}</Box>
  <Box ofTerms>
    {#each areas as area (area)}{@render row(area)}{/each}
  </Box>
</RoundEnd>

{#snippet row(key: (typeof rows)[number])}
  {const estimate = $derived(outcome.after[key])}
  <div class={['row', { overall: key === 'overall' }]}>
    <dt>{t[key]}</dt>
    <dd>
      <span class="number">{textOf(estimate)}</span>
      {#if hasChanges}<span class="change">{change(key)}</span>{/if}
    </dd>
    <dd aria-hidden="true"><Scale {estimate} {start} board={key === 'overall'} /></dd>
  </div>
{/snippet}

<style>
  .row {
    /* The dots of the scales stand out from the box. */
    --ground: var(--box);
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.25rem 0.75rem;
    padding: 0.4375rem 0.875rem;
  }

  /* The line between two rows ends where their text does, as in every other box. */
  .row:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  dt {
    /* Otherwise the numbers take so much room that even a short word is broken. */
    hyphens: manual;
  }

  dd {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: flex-end;
    column-gap: 0.75rem;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }

  dd[aria-hidden] {
    display: block;
    grid-column: 1 / -1;
  }

  /* It is read after the number, but stands before it. There, nobody takes it for a part of the sum. */
  .change {
    order: -1;
    color: var(--quiet);
  }

  .overall {
    row-gap: 0.625rem;
    padding-block: 0.625rem 0.875rem;
  }

  .overall .number {
    font-size: min(1.625rem, 9cqi);
    font-weight: 600;
    line-height: 1.2;
  }

  /* `RoundEnd.svelte` is what these widths are about. In a wide window, every area has a single line. The numbers are as wide as they get, so the changes
     stand below each other. */
  @container (width >= 32rem) {
    .row:not(.overall) {
      grid-template-columns: minmax(0, 1fr) 11.875rem auto;
      min-height: 2.5rem;
      padding-block: 0.25rem;
    }

    .row:not(.overall) dd[aria-hidden] {
      grid-area: 1 / 2;
    }

    .row:not(.overall) .number {
      min-width: 6.5em;
      text-align: end;
    }

    .row:not(.overall) .change {
      min-width: 3em;
      text-align: end;
    }
  }

  /* On a phone with large letters, a name and its number do not fit side by side. */
  @container (width < 18rem) {
    .row {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (forced-colors: active) {
    .row:not(:first-child) {
      border-top: 1px solid;
    }
  }
</style>
