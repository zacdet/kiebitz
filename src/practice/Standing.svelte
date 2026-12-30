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
    /** Whether it is one of many. Then the totals are only a tooltip, and there for screen readers. */
    isInList?: boolean;
  }

  let { name, standing, now, isInList = false }: Props = $props();

  const t = $derived(texts({ de, en }));

  const right = $derived(standing.latest.filter(Boolean).length);
  const when = $derived(
    standing.last === undefined ? '' : `${t.last} ${ago(standing.last, now, language.current)}`,
  );
</script>

{#snippet squares()}
  <!-- Two ranks of ten squares, because a round has ten puzzles -->
  <span class="latest" aria-hidden="true">
    {#each standing.latest as solved, i (i)}<i class={{ solved }}></i>{/each}
  </span>
{/snippet}

{#snippet share()}<span class="quiet">{right} {t.of} {standing.latest.length}</span>{/snippet}

{#if standing.last === undefined}
  {name}
{:else if isInList}
  <span class="in-list" title="{standing.solved} {t.solved}, {when}">
    <span class="name">{name}</span>
    <span class="hidden">{standing.solved} {t.solved}, {when}</span>
    {@render share()}
    {@render squares()}
  </span>
{:else}
  <span class="standing">
    <span>{name}</span>
    {@render squares()}
    <span class="quiet">
      {standing.solved}
      {t.solved}, <span class="last">{when}</span>
    </span>
    {@render share()}
  </span>
{/if}

<style>
  .standing {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 1rem;
    align-items: center;
  }

  .in-list {
    display: flex;
    align-items: center;
    column-gap: 0.75rem;
  }

  .name {
    flex: 1;
    min-width: 0;
  }

  .in-list .quiet {
    font-size: var(--small);
    white-space: nowrap;
  }

  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* On a phone with large letters, one stands below the other. */
  @container (width < 18rem) {
    .standing {
      grid-template-columns: minmax(0, 1fr);
    }

    .in-list {
      flex-wrap: wrap;
    }

    .name {
      flex-basis: 100%;
    }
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
    border-radius: 0.0938rem;
    box-shadow: inset 0 0 0 1px var(--quiet);
  }

  .solved {
    background: var(--accent);
    box-shadow: none;
  }
</style>
