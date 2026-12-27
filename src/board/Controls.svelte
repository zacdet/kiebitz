<script lang="ts">
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';
  import type { Line } from './line';

  interface Props {
    line: Line;
    /** Where the way forward leads from here, if not along the line. */
    onward?: Line;
    /** The side at the bottom of the board. */
    orientation: Color;
  }

  let { line = $bindable(), onward, orientation = $bindable() }: Props = $props();

  const t = $derived(texts({ de, en }));

  // Bars stand for the ends of the line, arrows for the way there.
  const steps = $derived([
    { key: 'ArrowUp', label: t.first, to: line.first(), icon: 'M6 5v14M18 6l-8 6 8 6z' },
    { key: 'ArrowLeft', label: t.back, to: line.back(), icon: 'M16 6l-8 6 8 6z' },
    { key: 'ArrowRight', label: t.forward, to: onward ?? line.forward(), icon: 'M8 6l8 6-8 6z' },
    { key: 'ArrowDown', label: t.last, to: onward ?? line.last(), icon: 'M18 5v14M6 6l8 6-8 6z' },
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
  <button aria-label={t.flip} title={t.flip} onclick={() => (orientation = opposite(orientation))}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
    </svg>
  </button>
</div>

<style>
  .controls {
    display: flex;
    margin-right: -0.5rem;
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
