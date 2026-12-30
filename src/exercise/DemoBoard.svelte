<script lang="ts">
  import { untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import StepButtons from '../board/StepButtons.svelte';
  import de from '../i18n/de/demo';
  import en from '../i18n/en/demo';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { Playback, type Demo } from './demo';
  import Stage from './Stage.svelte';

  interface Props {
    /** It never changes: another demo needs another board. */
    demo: Demo;
    /** What it is an example of. */
    about: string | undefined;
    /** The player goes on without the demo, whether it is over or not. */
    onleave: () => void;
  }

  let { demo, about, onleave }: Props = $props();

  const t = $derived(texts({ de, en }));

  let playback = $state.raw(untrack(() => Playback.of(demo)));

  const text = $derived(texts(playback.text));

  /** How long a step stays: enough to look at the board, and to read. In milliseconds */
  const pause = $derived(2500 + 300 * text.split(' ').length);

  $effect(() => {
    if (!playback.runs) return;
    const timer = setTimeout(() => (playback = playback.proceed()), pause);
    return () => clearTimeout(timer);
  });

  const ways = $derived([
    {
      key: 'ArrowUp',
      label: t.again,
      to: playback.again(),
      icon: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v5h5',
    },
    {
      key: 'ArrowLeft',
      label: t.back,
      to: playback.back(),
      icon: 'M15 6l-6 6 6 6',
      command: 'previous' as const,
    },
    {
      key: 'ArrowRight',
      label: t.forward,
      to: playback.forward(),
      icon: 'M9 6l6 6-6 6',
      command: 'next' as const,
    },
  ]);
</script>

<Stage>
  {#snippet board()}
    <!-- It waits for a player who draws. -->
    <Board
      position={playback.line.position}
      lastMove={playback.line.lastMove}
      canMove={false}
      marks={playback.marks}
      onmove={() => {}}
      ondraw={() => (playback = playback.stop())}
    />
  {/snippet}
  {#snippet message()}<p role="status">{text}</p>{/snippet}
  {#snippet next()}
    {#if playback.isOver}
      <MainButton onclick={onleave}>{t.start}</MainButton>
    {:else}
      <GreyButton onclick={onleave}>{t.skip}</GreyButton>
    {/if}
  {/snippet}
  {#snippet reason()}<p class="about">{t.demo}<br />{about}</p>{/snippet}
  {#snippet steps()}<StepButtons steps={ways} bind:at={playback} />{/snippet}
</Stage>

<style>
  p {
    margin: 0;
  }

  /* As high as the reason below a puzzle */
  .about {
    min-height: calc(var(--lines) * 1lh);
    color: var(--quiet);
  }
</style>
