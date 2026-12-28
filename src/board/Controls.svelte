<script lang="ts">
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import type { Snippet } from 'svelte';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';
  import type { Line } from './line';
  import StepButtons from './StepButtons.svelte';

  interface Props {
    line: Line;
    /** Where the way forward leads from here, if not along the line. */
    onward?: Line;
    /** The side at the bottom of the board. */
    orientation: Color;
    /** More buttons, to the right of these. */
    children?: Snippet;
  }

  let { line = $bindable(), onward, orientation = $bindable(), children }: Props = $props();

  const t = $derived(texts({ de, en }));

  // Bars stand for the ends of the line, arrows for the way there.
  const steps = $derived([
    { key: 'ArrowUp', label: t.first, to: line.first(), icon: 'M6 5v14M18 6l-8 6 8 6z' },
    { key: 'ArrowLeft', label: t.back, to: line.back(), icon: 'M16 6l-8 6 8 6z' },
    { key: 'ArrowRight', label: t.forward, to: onward ?? line.forward(), icon: 'M8 6l8 6-8 6z' },
    { key: 'ArrowDown', label: t.last, to: onward ?? line.last(), icon: 'M18 5v14M6 6l8 6-8 6z' },
  ]);
</script>

<StepButtons {steps} bind:at={line}>
  <button aria-label={t.flip} title={t.flip} onclick={() => (orientation = opposite(orientation))}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
    </svg>
  </button>
  {@render children?.()}
</StepButtons>
