<!-- What belongs together: a box with one row for each entry, its name above it and a sentence below. A
     box never stands in another one. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends HTMLAttributes<HTMLElement> {
    label?: string | undefined;
    note?: string | undefined;
    /** Its rows are terms with what belongs to them, each a `div` with a `dt` and a `dd`. */
    ofTerms?: boolean;
    /** Its rows, see `BoxRow.svelte` */
    children: Snippet;
  }

  let { label, note, ofTerms = false, children, ...rest }: Props = $props();
</script>

<section {...rest}>
  {#if label}<h2>{label}</h2>{/if}
  <svelte:element this={ofTerms ? 'dl' : 'ul'} class="box">{@render children()}</svelte:element>
  {#if note}<p>{note}</p>{/if}
</section>

<style>
  section {
    margin-top: 1.375rem;
  }

  section:first-child {
    margin-top: 0.5rem;
  }

  h2 {
    margin: 0 0.875rem 0.4375rem;
    font-size: inherit;
    font-weight: 600;
  }

  .box {
    padding: 0;
    margin: 0;
    border-radius: 0.75rem;
    background: var(--box);
    box-shadow: inset 0 0 0 1px var(--line);
    list-style: none;
  }

  p {
    margin: 0.4375rem 0.875rem 0;
    font-size: var(--small);
    color: var(--quiet);
  }

  @media (forced-colors: active) {
    .box {
      outline: 1px solid;
    }
  }
</style>
