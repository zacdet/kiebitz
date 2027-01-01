<!-- Any button that is not the main one -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Command } from '../progress/mac-shell';

  interface Props {
    /** Where it leads, or what it does. With both, it does that before it leads there. */
    href?: string;
    onclick?: () => void;
    /** Nothing happens at the moment. The keyboard can still choose it, and stays there. */
    disabled?: boolean;
    /** For a button that stays pressed until the next click: whether it is */
    pressed?: boolean | undefined;
    /** Where the menu of the Mac app has it as well, what it is called there */
    command?: Command;
    children: Snippet;
  }

  let { href, onclick, disabled = false, pressed, command, children }: Props = $props();
</script>

{#if href}
  <a
    href={disabled ? undefined : href}
    role={disabled ? 'link' : undefined}
    tabindex={disabled ? 0 : undefined}
    aria-disabled={disabled || undefined}
    onclick={() => disabled || onclick?.()}
  >
    {@render children()}
  </a>
{:else}
  <button
    data-command={command}
    aria-pressed={pressed}
    aria-disabled={disabled || undefined}
    onclick={() => disabled || onclick?.()}
  >
    {@render children()}
  </button>
{/if}

<style>
  a,
  button {
    display: inline-block;
    box-sizing: border-box;
    min-height: 1.875rem;
    /* Whoever has little room for a row of them sets `--side`. */
    padding: calc(0.25rem - 1px) calc(var(--side, min(0.875rem, 5vw)) - 1px);
    /* Where a system replaces the colours, this can be seen. */
    border: 1px solid transparent;
    border-radius: 99rem;
    line-height: 1.375rem;
    text-align: center;
    text-decoration: none;
    color: var(--ink);
    background: var(--fill);
  }

  a[href]:hover,
  button:hover:enabled {
    background: var(--fill-under-mouse);
  }

  a[href]:active,
  button:active:enabled {
    background: var(--down);
  }

  [aria-pressed='true'],
  [aria-pressed='true']:is(:hover, :active):enabled {
    font-weight: 600;
    background: var(--down);
  }

  /* Not `opacity`: the ring around it has to stay as clear as ever. */
  [aria-disabled='true'],
  [aria-disabled='true']:is(:hover, :active):enabled {
    color: color-mix(in srgb, var(--ink) 35%, transparent);
    background: color-mix(in srgb, var(--fill) 35%, transparent);
    cursor: default;
  }

  @media (forced-colors: active) {
    [aria-disabled='true'],
    [aria-disabled='true']:is(:hover, :active):enabled {
      color: GrayText;
    }

    /* As with the tabs */
    [aria-pressed='true'],
    [aria-pressed='true']:is(:hover, :active):enabled {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }

  @media (pointer: coarse) {
    a,
    button {
      min-height: 2.75rem;
      padding-block: calc(0.6875rem - 1px);
    }
  }
</style>
