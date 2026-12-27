<script lang="ts">
  import { untrack } from 'svelte';
  import { on } from 'svelte/events';
  import Board from '../board/Board.svelte';
  import de from '../i18n/de/demo';
  import en from '../i18n/en/demo';
  import { texts } from '../i18n/language.svelte';
  import { Playback, type Demo } from './demo';

  interface Props {
    /** It never changes: another demo needs another board. */
    demo: Demo;
    /** What it is an example of. */
    about: string | undefined;
    /** The player has seen enough, whether it is over or not. */
    onover: () => void;
  }

  let { demo, about, onover }: Props = $props();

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

  const steps = $derived([
    {
      key: 'ArrowUp',
      label: t.again,
      to: playback.again(),
      isPossible: true,
      icon: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v5h5',
    },
    {
      key: 'ArrowLeft',
      label: t.back,
      to: playback.back(),
      isPossible: playback.back() !== playback,
      icon: 'M16 6l-8 6 8 6z',
    },
    {
      key: 'ArrowRight',
      label: t.forward,
      to: playback.forward(),
      isPossible: !playback.isOver,
      icon: 'M8 6l8 6-8 6z',
    },
  ]);

  function onkeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const step = steps.find(({ key }) => key === event.key);
    if (!step) return;
    // The page must not scroll as well.
    event.preventDefault();
    playback = step.to;
  }

  /** It waits for a player who draws, with the right button or with shift. */
  function waitForDrawings(element: HTMLElement) {
    return on(element, 'pointerdown', ({ button, shiftKey }) => {
      if (button === 2 || shiftKey) playback = playback.stop();
    });
  }
</script>

<svelte:window {onkeydown} />

<div {@attach waitForDrawings}>
  <Board
    position={playback.line.position}
    lastMove={playback.line.lastMove}
    canMove={false}
    marks={playback.marks}
    onmove={() => {}}
  />
</div>
<div class="below">
  <div class="rows">
    <p class="text" role="status">{text}</p>
    <button class={{ over: true, primary: playback.isOver }} onclick={onover}>
      {playback.isOver ? t.start : t.skip}
    </button>
    <p class="about">{t.demo}<br />{about}</p>
    <div class="controls">
      {#each steps as { key, label, to, isPossible, icon } (key)}
        <button
          aria-label={label}
          title={label}
          disabled={!isPossible}
          onclick={() => (playback = to)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  .below {
    container-type: inline-size;
    margin-top: 0.5rem;
    /* The second click of a double click on the way here would mark a word. */
    -webkit-user-select: none;
    user-select: none;
  }

  /* The same rows as below a puzzle, and as high. So nothing moves, whatever a step has to say. */
  .rows {
    display: grid;
    grid-template: 'text over' minmax(3rem, auto) 'about controls' 2.75rem / 1fr auto;
    align-items: center;
    column-gap: 0.5rem;
  }

  p {
    margin: 0;
  }

  .text {
    grid-area: text;
  }

  .about {
    grid-area: about;
    font-size: 0.875rem;
    color: var(--quiet);
  }

  .over {
    grid-area: over;
    height: 2.75rem;
  }

  .over:not(.primary) {
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }

  .controls {
    grid-area: controls;
    display: flex;
    margin-right: -0.5rem;
  }

  .controls button {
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

  /* On a narrow page, the text needs all of the first row. The button is on the left, because the
     puzzle has something to click on the right, and the second click of a double click hits it. */
  @container (width < 30rem) {
    .rows {
      grid-template:
        'text text' minmax(3rem, auto)
        'about about' 2.5rem
        'over controls' 2.75rem / 1fr auto;
    }

    .over {
      justify-self: start;
    }

    .over:not(.primary) {
      margin-left: -0.5rem;
    }
  }
</style>
