<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import Meaning from '../rating/Meaning.svelte';
  import { textOf } from '../rating/rating';
  import Scale from '../rating/Scale.svelte';
  import type { Outcome } from './played';

  interface Props {
    outcome: Outcome;
    /** Whether there are results that could not be kept. */
    notKept: boolean;
    onagain: () => void;
  }

  let { outcome, notKept, onagain }: Props = $props();

  const t = $derived(texts({ de, en }));

  const areas = ['tactics', 'calculation', 'endgame', 'strategy'] as const;
  const rows = ['overall', ...areas] as const;

  /** What the round has changed, as the difference between the numbers the player gets to see. */
  function change(key: (typeof rows)[number]): string {
    const { before, after } = outcome;
    const points = Math.round(after[key].rating) - Math.round(before[key].rating);
    if (before[key].count === 0 || points === 0) return '';
    return points > 0 ? `+${points}` : `−${-points}`;
  }

  /** Whether there is a column for changes. The very first round has nothing to compare with. */
  const hasChanges = $derived(rows.some(change));

  /** Whether a click has begun on this page. */
  let isBegun = false;

  /**
   * The second click of a double click on the button before may already meet this page. It must not
   * do anything here: neither mark a number nor lead on to the next page.
   */
  function ignoreRest(event: MouseEvent) {
    // Clicks in a row are counted from 1. A key that clicks counts as 0.
    if (event.detail < 2) isBegun = true;
    if (isBegun) return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<svelte:window onmousedowncapture={ignoreRest} onclickcapture={ignoreRest} />

<h2>{outcome.solved} {t.of} {outcome.count} {t.solved}</h2>
{#if notKept}
  <p role="alert">{t.notKept}</p>
{/if}
<dl>{@render row('overall')}</dl>
{#if outcome.after.overall.count > 0}<Meaning />{/if}
<dl>
  {#each areas as area (area)}{@render row(area)}{/each}
</dl>
<div class="next">
  <button class="primary" onclick={onagain}>{t.again}</button>
  <a href="#profile">{t.profile}</a>
</div>

{#snippet row(key: (typeof rows)[number])}
  {const estimate = $derived(outcome.after[key])}
  <div class={key}>
    <dt>{t[key]}</dt>
    <dd>
      {textOf(estimate)}
      {#if hasChanges}<span>{change(key)}</span>{/if}
    </dd>
    <dd aria-hidden="true"><Scale {estimate} board={key === 'overall'} /></dd>
  </div>
{/snippet}

<style>
  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  dl {
    display: grid;
    gap: 1rem;
    margin: 1rem 0 0;
  }

  dl > div {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: 0.25rem 0.5rem;
  }

  dt {
    color: var(--quiet);
  }

  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }

  dd[aria-hidden] {
    grid-column: 1 / -1;
  }

  .overall dd {
    font-size: 1.5rem;
  }

  .strategy {
    margin-top: 1rem;
  }

  /* Far enough away not to be read as a part of the sum, and always in the same place */
  span {
    display: inline-block;
    min-width: 3.5em;
    text-align: right;
    color: var(--quiet);
  }

  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    margin-top: 1.5rem;
  }

  a {
    line-height: 2.75rem;
    color: var(--quiet);
  }
</style>
