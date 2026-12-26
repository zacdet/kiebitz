<script lang="ts">
  import { untrack } from 'svelte';
  import { on } from 'svelte/events';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import Why from '../why/Why.svelte';
  import { Attempt } from './attempt';
  import type { Puzzle } from './puzzle';

  interface Props {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    onnext: () => void;
  }

  let { puzzle, onnext }: Props = $props();

  /** How long the board waits before it goes on by itself, in milliseconds. */
  const pauses: Partial<Record<Attempt['phase'], number>> = {
    opponent: 600,
    over: 1000,
    solution: 1200,
  };
  /** The same where it shows why the solution works: there is more to look at, and to read. */
  const pauseForMotif = 3000;

  const t = $derived(texts({ de, en }));

  let attempt = $state.raw(untrack(() => Attempt.at(puzzle)));
  let orientation = $state(untrack(() => attempt.player));

  // On their own, because a new position clears what the player has drawn. New marks must not.
  const position = $derived(attempt.line.position);
  const lastMove = $derived(attempt.line.lastMove);

  /** What the solution brings, as soon as it is on the board. */
  const gain = $derived(attempt.why?.gain);

  const message = $derived.by(() => {
    if (attempt.solved === undefined) {
      return attempt.player === 'white' ? t.findForWhite : t.findForBlack;
    }
    if (gain) return attempt.solved ? t[gain] : `${t.solution}: ${t[gain]}`;
    return attempt.solved ? t.solved : t.failed;
  });

  // Only another pause starts it again, so the opponent does not wait for a player who browses.
  const pause = $derived(attempt.motif ? pauseForMotif : pauses[attempt.phase]);

  $effect(() => {
    if (pause === undefined) return;
    const timer = setInterval(() => (attempt = attempt.proceed()), pause);
    return () => clearInterval(timer);
  });

  /** The solution waits for a player who draws, with the right button or with shift. */
  function waitForDrawings(element: HTMLElement) {
    return on(element, 'pointerdown', ({ button, shiftKey }) => {
      if (button === 2 || shiftKey) attempt = attempt.stop();
    });
  }
</script>

<div {@attach waitForDrawings}>
  <Board
    {position}
    {lastMove}
    {orientation}
    canMove={attempt.canMove}
    marks={attempt.marks}
    onmove={(move) => (attempt = attempt.play(move))}
  />
</div>
<div class="message">
  <p
    role="status"
    class={{ right: attempt.solved === true, wrong: attempt.solved === false && !gain }}
  >
    {message}
  </p>
  {#if attempt.solved !== undefined}
    <button class="primary" onclick={onnext}>{t.next}</button>
  {/if}
</div>
<div class="bottom">
  <div class="why"><Why why={attempt.why} /></div>
  <Controls
    bind:line={() => attempt.line, (line) => (attempt = attempt.browse(line))}
    bind:orientation
  />
</div>

<style>
  /* So high that nothing moves when the button appears. */
  .message {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 3rem;
    margin-top: 0.5rem;
  }

  p {
    margin: 0;
  }

  /* The signs that the board shows as well, but only for a moment */
  .right::before {
    content: '✓ ';
    color: var(--right);
  }

  .wrong::before {
    content: '✗ ';
    color: var(--wrong);
  }

  /* The reason stands next to the arrows, or above them where the longest one would need more than
     two lines there. */
  .bottom {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    column-gap: 0.5rem;
  }

  .why {
    flex: 1 1 16.75rem;
  }
</style>
