<script lang="ts">
  import type { Color } from 'chessops/types';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';
  import FlipButton from './FlipButton.svelte';
  import type { Line } from './line';
  import StepButtons from './StepButtons.svelte';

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
    {
      key: 'ArrowUp',
      label: t.first,
      to: line.first(),
      icon: 'M6 5v14M18 6l-8 6 8 6z',
      command: 'first' as const,
    },
    {
      key: 'ArrowLeft',
      label: t.back,
      to: line.back(),
      icon: 'M16 6l-8 6 8 6z',
      command: 'previous' as const,
    },
    {
      key: 'ArrowRight',
      label: t.forward,
      to: onward ?? line.forward(),
      icon: 'M8 6l8 6-8 6z',
      command: 'next' as const,
    },
    {
      key: 'ArrowDown',
      label: t.last,
      to: onward ?? line.last(),
      icon: 'M18 5v14M6 6l8 6-8 6z',
      command: 'last' as const,
    },
  ]);
</script>

<StepButtons {steps} bind:at={line}>
  <FlipButton bind:orientation />
</StepButtons>
