<!-- The one thing to do next. It is the only button in colour, and Enter does the same as a click on it, see
     `main-button.ts`. Where there are two of them, as before a game, Enter does nothing. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Where it leads, or what it does */
    href?: string;
    onclick?: (event: MouseEvent) => void;
    /** Nothing happens at the moment. The keyboard can still choose it, and stays there. */
    disabled?: boolean;
    /** The elements that say what it is for: its name and more about it */
    labelledby?: string;
    describedby?: string;
    children: Snippet;
  }

  let { href, onclick, disabled = false, labelledby, describedby, children }: Props = $props();

  const about = $derived({
    'aria-labelledby': labelledby,
    'aria-describedby': describedby,
    'data-main': '',
  });
</script>

{#if href}
  <a {href} {...about}>{@render children()}</a>
{:else}
  <button
    aria-disabled={disabled || undefined}
    onclick={(event) => disabled || onclick?.(event)}
    {...about}
  >
    {@render children()}
  </button>
{/if}

<style>
  a,
  button,
  button:hover:enabled {
    display: inline-block;
    box-sizing: border-box;
    min-height: 1.875rem;
    padding: calc(0.25rem - 2px) calc(min(1rem, 5vw) - 2px);
    /* Where a system replaces the colours, this can be seen. Nothing else shows there that it is a
       button, and the main one. */
    border: 2px solid transparent;
    border-radius: 99rem;
    font-weight: 500;
    line-height: 1.375rem;
    text-align: center;
    text-decoration: none;
    color: var(--on-accent);
    background: var(--accent);
  }

  a:hover,
  button:hover:enabled {
    background: color-mix(in srgb, var(--accent) 90%, var(--ink));
  }

  a:active,
  button:active:enabled {
    background: color-mix(in srgb, var(--accent) 78%, var(--ink));
  }

  [aria-disabled='true'],
  [aria-disabled='true']:is(:hover, :active):enabled {
    background: var(--accent);
    opacity: 0.35;
    cursor: default;
  }

  /* On the button itself, the ring could hardly be seen. */
  a:focus-visible,
  button:focus-visible {
    outline-offset: 2px;
  }

  @media (pointer: coarse) {
    a,
    button,
    button:hover:enabled {
      min-height: 2.75rem;
      padding-block: calc(0.6875rem - 2px);
    }
  }
</style>
