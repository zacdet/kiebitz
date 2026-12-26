<script lang="ts">
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import type { Line } from './line';

  interface Props {
    line: Line;
    /** The side at the bottom of the board. */
    orientation: Color;
  }

  let { line = $bindable(), orientation = $bindable() }: Props = $props();

  // Bars stand for the ends of the line, arrows for the way there.
  const steps = $derived([
    { key: 'ArrowUp', label: 'To the start', to: line.first(), icon: 'M6 5v14M18 6l-8 6 8 6z' },
    { key: 'ArrowLeft', label: 'Back', to: line.back(), icon: 'M16 6l-8 6 8 6z' },
    { key: 'ArrowRight', label: 'Forward', to: line.forward(), icon: 'M8 6l8 6-8 6z' },
    { key: 'ArrowDown', label: 'To the end', to: line.last(), icon: 'M18 5v14M6 6l8 6-8 6z' },
  ]);

  function onkeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const step = steps.find(({ key }) => key === event.key);
    if (!step) return;
    // The page must not scroll as well.
    event.preventDefault();
    line = step.to;
  }
</script>

<svelte:window {onkeydown} />

<div class="controls">
  {#each steps as { key, label, to, icon } (key)}
    <button aria-label={label} title={label} disabled={to === line} onclick={() => (line = to)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
    </button>
  {/each}
  <button
    aria-label="Flip board"
    title="Flip board"
    onclick={() => (orientation = opposite(orientation))}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
    </svg>
  </button>
</div>

<style>
  .controls {
    display: flex;
  }

  button {
    width: 2.75rem;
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
