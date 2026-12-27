<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import Meaning from '../rating/Meaning.svelte';
  import { hasNumber } from '../rating/rating';
  import { scaleFor } from '../rating/scale';
  import Scale from '../rating/Scale.svelte';
  import { textOf } from '../rating/text';
  import type { Outcome } from './played';

  interface Props {
    outcome: Outcome;
    /** Whether there are results that could not be kept. */
    notKept: boolean;
    /** Begins another round of this kind. There is only one test. */
    onagain?: () => void;
  }

  let { outcome, notKept, onagain }: Props = $props();

  const t = $derived(texts({ de, en }));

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

<h2>{outcome.solved} {t.of} {outcome.count} {t.solved}</h2>
{#if notKept}
  <p role="alert">{t.notKept}</p>
{/if}
<dl>{@render row('overall')}</dl>
{#if fits}<Meaning />{/if}
<dl>
  {#each areas as area (area)}{@render row(area)}{/each}
</dl>
<div class="next">
  <a class="primary" href="#start">{t.onward}</a>
  {#if onagain}<button class="quiet" onclick={onagain}>{t.again}</button>{/if}
  <a class="quiet" href="#profile">{t.profile}</a>
</div>

{#snippet row(key: (typeof rows)[number])}
  {const estimate = $derived(outcome.after[key])}
  <div class={key}>
    <dt>{t[key]}</dt>
    <dd>
      {textOf(estimate)}
      {#if hasChanges}<span>{change(key)}</span>{/if}
    </dd>
    <dd aria-hidden="true"><Scale {estimate} {start} board={key === 'overall'} /></dd>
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
    /* On a phone, all three fit side by side only like this. */
    column-gap: min(1.5rem, 4vw);
    margin-top: 1.5rem;
  }

  .quiet {
    line-height: 2.75rem;
    text-decoration: underline;
    color: var(--quiet);
  }
</style>
