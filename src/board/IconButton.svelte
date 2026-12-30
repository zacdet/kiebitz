<script lang="ts">
  import type { Command } from '../progress/mac-shell';

  interface Props {
    /** What it does. */
    label: string;
    /** Drawn with a line, 24 units wide and high. */
    icon: string;
    disabled?: boolean;
    /** Where the menu of the Mac app has it as well, what it is called there. */
    command?: Command | undefined;
    onclick: () => void;
  }

  let { label, icon, disabled = false, command, onclick }: Props = $props();
</script>

<button aria-label={label} title={label} data-command={command} {disabled} {onclick}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
</button>

<style>
  /* On a phone with large letters, a row of them may have less room than that. */
  button {
    width: 2.75rem;
    min-width: 0;
    height: 2.75rem;
    padding: 0.5rem;
  }

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
