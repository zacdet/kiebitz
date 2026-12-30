<script lang="ts">
  import { untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import StepButtons from '../board/StepButtons.svelte';
  import de from '../i18n/de/demo';
  import en from '../i18n/en/demo';
  import { texts } from '../i18n/language.svelte';
  import { Playback, type Demo } from './demo';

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

  const steps = $derived([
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
      icon: 'M16 6l-8 6 8 6z',
      command: 'previous' as const,
    },
    {
      key: 'ArrowRight',
      label: t.forward,
      to: playback.forward(),
      icon: 'M8 6l8 6-8 6z',
      command: 'next' as const,
    },
  ]);
</script>

<!-- It waits for a player who draws. -->
<Board
  position={playback.line.position}
  lastMove={playback.line.lastMove}
  canMove={false}
  marks={playback.marks}
  onmove={() => {}}
  ondraw={() => (playback = playback.stop())}
/>
<div class="below">
  <div class="rows">
    <p class="text" role="status">{text}</p>
    <button class={{ leave: true, primary: playback.isOver }} onclick={onleave}>
      {playback.isOver ? t.start : t.skip}
    </button>
    <p class="about">{t.demo}<br />{about}</p>
    <div class="steps"><StepButtons {steps} bind:at={playback} /></div>
  </div>
</div>

<style>
  .below {
    container-type: inline-size;
    margin-top: 0.5rem;
  }

  /* The same rows as below a puzzle, and as high, apart from what the player can ask for there after
     a wrong move. So nothing moves, whatever a step has to say. */
  .rows {
    display: grid;
    grid-template: 'text leave' minmax(3rem, auto) 'about steps' 2.75rem / 1fr auto;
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

  .leave {
    grid-area: leave;
    height: 2.75rem;
  }

  .leave:not(.primary) {
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }

  /* They stay at the edge when the button above them gets wider. */
  .steps {
    grid-area: steps;
    justify-self: end;
  }

  /* On a narrow page, the text needs all of the first row. The button goes next to the arrows. */
  @container (width < 30rem) {
    .rows {
      grid-template:
        'text text' minmax(3rem, auto)
        'about about' minmax(2.5rem, auto)
        'leave steps' 2.75rem / 1fr auto;
    }

    .leave {
      justify-self: start;
    }

    .leave:not(.primary) {
      margin-left: -0.5rem;
    }
  }

  /* On a phone with large letters, not even these two fit side by side. */
  @container (width < 18rem) {
    .rows {
      grid-template:
        'text' minmax(3rem, auto)
        'about' minmax(2.5rem, auto)
        'leave' 2.75rem
        'steps' 2.75rem / minmax(0, 1fr);
    }
  }
</style>
