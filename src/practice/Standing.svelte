<script lang="ts">
  import { ago } from '../i18n/ago';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { language, texts } from '../i18n/language.svelte';
  import type { Standing } from './standing';

  interface Props {
    /** The name of the exercise. */
    name: string;
    standing: Standing;
    now: Date;
  }

  let { name, standing, now }: Props = $props();

  const t = $derived(texts({ de, en }));

  const right = $derived(standing.latest.filter(Boolean).length);
</script>

<span class="standing">
  <span class="name">{name}</span>
  {#if standing.last !== undefined}
    <!-- Two ranks of ten squares, because a round has ten puzzles -->
    <span class="latest" aria-hidden="true">
      {#each standing.latest as solved, i (i)}<i class={{ solved }}></i>{/each}
    </span>
    <span class="quiet">
      {standing.solved}
      {t.solved}, <span class="last">{t.last} {ago(standing.last, now, language.current)}</span>
    </span>
    <span class="quiet">{right} {t.of} {standing.latest.length}</span>
  {/if}
</span>

<style>
  .standing {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 1rem;
    align-items: center;
  }

  /* On a phone with large letters, one stands below the other. */
  @container (width < 18rem) {
    .standing {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* Where all of it is a link, the name looks like one. */
  :global(a) .name {
    text-decoration: underline;
    text-decoration-color: var(--quiet);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }

  .quiet {
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    color: var(--quiet);
  }

  /* If there is no room for all of it in one line, this moves to the next one as a whole. */
  .last {
    display: inline-block;
  }

  .latest {
    display: grid;
    grid-template-columns: repeat(10, 0.4375rem);
    gap: 0.125rem;
    /* Even where a system replaces all other colours */
    forced-color-adjust: none;
  }

  i {
    height: 0.4375rem;
    box-shadow: inset 0 0 0 1px var(--quiet);
  }

  .solved {
    background: var(--quiet);
  }
</style>
