<script lang="ts">
  import type { Command } from '../progress/mac-shell';

  interface Props {
    /** What it does. */
    label: string;
    /** Drawn with a line, 24 units wide and high. */
    icon: string;
    /** Nothing happens at the moment. The keyboard can still choose it, and stays there. */
    disabled?: boolean;
    /** Where the menu of the Mac app has it as well, what it is called there. */
    command?: Command | undefined;
    onclick: () => void;
  }

  let { label, icon, disabled = false, command, onclick }: Props = $props();
</script>

<button
  aria-label={label}
  title={label}
  data-command={command}
  aria-disabled={disabled || undefined}
  onclick={() => disabled || onclick()}
>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
</button>

<style>
  /* On a phone with large letters, a row of them may have less room than that. */
  button {
    display: grid;
    place-items: center;
    width: 2rem;
    min-width: 0;
    height: 1.875rem;
    padding: 0;
    border-radius: 99rem;
    color: var(--ink);
  }

  button:active:enabled {
    background: var(--down);
  }

  /* Not `opacity`: the ring around it has to stay as clear as ever. */
  [aria-disabled='true'],
  [aria-disabled='true']:is(:hover, :active):enabled {
    color: color-mix(in srgb, var(--ink) 35%, transparent);
    background: none;
    cursor: default;
  }

  @media (forced-colors: active) {
    [aria-disabled='true'],
    [aria-disabled='true']:is(:hover, :active):enabled {
      color: GrayText;
    }
  }

  svg {
    width: min(1.125rem, 100%);
  }

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (pointer: coarse) {
    button {
      width: 2.75rem;
      height: 2.75rem;
    }

    svg {
      width: min(1.375rem, 100%);
    }
  }
</style>
