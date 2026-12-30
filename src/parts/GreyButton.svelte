<!-- Any button that is not the main one -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Where it leads, or what it does */
    href?: string;
    onclick?: () => void;
    /** Nothing happens at the moment. The keyboard can still choose it, and stays there. */
    disabled?: boolean;
    children: Snippet;
  }

  let { href, onclick, disabled = false, children }: Props = $props();
</script>

{#if href}
  <a {href}>{@render children()}</a>
{:else}
  <button aria-disabled={disabled || undefined} onclick={() => disabled || onclick?.()}>
    {@render children()}
  </button>
{/if}

<style>
  a,
  button {
    display: inline-block;
    box-sizing: border-box;
    min-height: 1.875rem;
    padding: 0.25rem min(0.875rem, 5vw);
    border-radius: 99rem;
    line-height: 1.375rem;
    text-align: center;
    text-decoration: none;
    color: var(--ink);
    background: var(--fill);
  }

  a:hover,
  button:hover:enabled {
    background: var(--press);
  }

  a:active,
  button:active:enabled {
    background: var(--down);
  }

  [aria-disabled='true'],
  [aria-disabled='true']:is(:hover, :active):enabled {
    background: var(--fill);
    opacity: 0.35;
    cursor: default;
  }

  @media (pointer: coarse) {
    a,
    button {
      min-height: 2.75rem;
      padding-block: 0.6875rem;
    }
  }

  @media (forced-colors: active) {
    a,
    button {
      border: 1px solid;
      padding-block: calc(0.25rem - 1px);
    }
  }
</style>
