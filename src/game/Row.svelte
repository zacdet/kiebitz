<script lang="ts">
  import type { RowLine } from './wording';

  interface Props {
    /** Where it leads, if anywhere */
    href?: string;
    /** What a click does if it leads nowhere, and whether what belongs to it is there */
    onclick?: () => void;
    expanded?: boolean;
    /** All but the first are small print. */
    lines: RowLine[];
  }

  let { href, onclick, expanded, lines }: Props = $props();
</script>

<!-- A row of a list, or something that looks like one. -->
{#if href}
  <a {href} class="row">{@render all()}</a>
{:else if onclick}
  <button {onclick} aria-expanded={expanded} class="row">{@render all()}</button>
{:else}
  <div class="row">{@render all()}</div>
{/if}

{#snippet all()}
  {#each lines as [left, right], i (i)}
    {const size = $derived({ quiet: i > 0 })}
    <span class="line">
      <span class={size}>{left}</span>
      {#if right}<span class={size}>{right}</span>{/if}
    </span>
  {/each}
{/snippet}

<style>
  .row {
    display: grid;
    align-content: center;
    box-sizing: border-box;
    width: calc(100% + 1rem);
    min-height: 2.75rem;
    padding: 0.375rem 0.5rem;
    margin: 0 -0.5rem;
    border-radius: 0.375rem;
    color: inherit;
    text-align: start;
    text-decoration: none;
  }

  /* On this ground, what is quiet elsewhere would be too pale. */
  a:hover,
  button:hover:enabled {
    --quiet: light-dark(#5e5e63, #b4b4b9);
    background: var(--press);
  }

  a:active,
  button:active:enabled {
    --quiet: var(--ink);
    background: var(--down);
  }

  /* Large letters may not leave enough room for both. */
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
  }

  .line > :nth-child(2) {
    margin-left: auto;
  }

  /* Nobody knows how long a name is. */
  .line > * {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .quiet {
    font-size: 0.875rem;
    /* Otherwise, a line may begin with the comma of a date. */
    overflow-wrap: normal;
    color: var(--quiet);
  }
</style>
