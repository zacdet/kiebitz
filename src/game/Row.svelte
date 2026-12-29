<script lang="ts">
  import type { RowLine } from './wording';

  interface Props {
    /** Where it leads, if anywhere */
    href?: string;
    /** All but the first are small print. */
    lines: RowLine[];
  }

  let { href, lines }: Props = $props();
</script>

<!-- A row of a list, or something that looks like one. -->
<svelte:element this={href ? 'a' : 'div'} {href} class="row">
  {#each lines as [left, right], i (i)}
    {const size = $derived({ quiet: i > 0 })}
    <span class="line">
      <span class={size}>{left}</span>
      {#if right}<span class={size}>{right}</span>{/if}
    </span>
  {/each}
</svelte:element>

<style>
  .row {
    display: grid;
    align-content: center;
    min-height: 2.75rem;
    padding: 0.375rem 0.5rem;
    margin: 0 -0.5rem;
    border-radius: 0.375rem;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    background: var(--press);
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

  .quiet {
    font-size: 0.875rem;
    /* Otherwise, a line may begin with the comma of a date. */
    overflow-wrap: normal;
    color: var(--quiet);
  }
</style>
