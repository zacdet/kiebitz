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

  // Bars stand for the ends of the line, angles for the way there.
  const steps = $derived([
    {
      key: 'ArrowUp',
      label: t.first,
      to: line.first(),
      icon: 'M6 6v12M17 6l-6 6 6 6',
      command: 'first' as const,
    },
    {
      key: 'ArrowLeft',
      label: t.back,
      to: line.back(),
      icon: 'M15 6l-6 6 6 6',
      command: 'previous' as const,
    },
    {
      key: 'ArrowRight',
      label: t.forward,
      to: onward ?? line.forward(),
      icon: 'M9 6l6 6-6 6',
      command: 'next' as const,
    },
    {
      key: 'ArrowDown',
      label: t.last,
      to: onward ?? line.last(),
      icon: 'M18 6v12M7 6l6 6-6 6',
      command: 'last' as const,
    },
  ]);
</script>

<StepButtons {steps} bind:at={line}>
  <FlipButton bind:orientation />
</StepButtons>
