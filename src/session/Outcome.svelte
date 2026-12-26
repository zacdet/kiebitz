<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import { range } from '../rating/rating';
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

  const rows = ['overall', 'tactics', 'calculation', 'endgame', 'strategy'] as const;

  /** What the round has changed, as the difference between the numbers the player gets to see. */
  function change(key: (typeof rows)[number]): string {
    const { before, after } = outcome;
    const points = Math.round(after[key].rating) - Math.round(before[key].rating);
    if (before[key].count === 0 || points === 0) return '';
    return points > 0 ? `+${points}` : `−${-points}`;
  }

  /** Whether there is a column for changes. The very first round has nothing to compare with. */
  const hasChanges = $derived(rows.some(change));
</script>

<h2>{outcome.solved} {t.of} {outcome.count} {t.solved}</h2>
{#if notKept}
  <p role="alert">{t.notKept}</p>
{/if}
<dl>
  {#each rows as key (key)}
    {const estimate = $derived(outcome.after[key])}
    <div class={key}>
      <dt>{t[key]}</dt>
      <dd>
        {estimate.count > 0
          ? `${Math.round(estimate.rating)} ± ${Math.round(range(estimate))}`
          : '–'}
        {#if hasChanges}<span>{change(key)}</span>{/if}
      </dd>
      <dd aria-hidden="true"><Scale {estimate} board={key === 'overall'} /></dd>
    </div>
  {/each}
</dl>
<button class="primary" onclick={onagain}>{t.again}</button>

<style>
  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  dl {
    display: grid;
    gap: 1rem;
    margin: 1rem 0 1.5rem;
  }

  dl > div {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    row-gap: 0.25rem;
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
</style>
