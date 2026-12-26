<script lang="ts">
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';
  import { on } from 'svelte/events';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import type { AttemptMade } from '../progress/result';
  import { Attempt } from './attempt';
  import type { Puzzle } from './puzzle';

  interface Props {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    /** Whether there are results that could not be kept so far, from this puzzle or another. */
    notKept: boolean;
    /** Whether the outcome of the round comes next, and not another puzzle. */
    last?: boolean;
    onresult: (attempt: AttemptMade) => void;
    onnext: () => void;
  }

  let { puzzle, notKept, last = false, onresult, onnext }: Props = $props();

  /** How long the board waits before it goes on by itself, in milliseconds. */
  const pauses: Partial<Record<Attempt['phase'], number>> = {
    opponent: 600,
    over: 1000,
    solution: 1200,
  };

  const t = $derived(texts({ de, en }));

  let attempt = $state.raw(untrack(() => Attempt.at(puzzle)));
  let orientation = $state(untrack(() => attempt.player));

  const message = $derived.by(() => {
    if (attempt.solved === undefined) {
      return attempt.player === 'white' ? t.findForWhite : t.findForBlack;
    }
    return attempt.solved ? t.solved : t.failed;
  });

  // Only a new phase starts it again, so the opponent does not wait for a player who browses.
  const pause = $derived(pauses[attempt.phase]);

  $effect(() => {
    if (pause === undefined) return;
    const timer = setInterval(() => (attempt = attempt.proceed()), pause);
    return () => clearInterval(timer);
  });

  /** When it became the player's turn for the first time. */
  let begin: number | undefined;

  $effect(() => {
    if (attempt.phase === 'player') begin ??= performance.now();
  });

  function play(move: NormalMove) {
    const { solved } = attempt;
    attempt = attempt.play(move);
    if (solved === undefined && attempt.solved !== undefined) {
      const { id, rating, deviation, area } = puzzle;
      onresult({
        puzzle: { id, rating, deviation, area },
        solved: attempt.solved,
        duration: Math.round(performance.now() - begin!),
      });
    }
  }

  /** The solution waits for a player who draws, with the right button or with shift. */
  function waitForDrawings(element: HTMLElement) {
    return on(element, 'pointerdown', ({ button, shiftKey }) => {
      if (button === 2 || shiftKey) attempt = attempt.stop();
    });
  }
</script>

<div {@attach waitForDrawings}>
  <Board
    position={attempt.line.position}
    lastMove={attempt.line.lastMove}
    {orientation}
    canMove={attempt.canMove}
    marks={attempt.marks}
    onmove={play}
  />
</div>
<div class="message">
  <div>
    <p role="status" class={{ right: attempt.solved === true, wrong: attempt.solved === false }}>
      {message}
    </p>
    {#if notKept}
      <p role="alert">{t.notKept}</p>
    {/if}
  </div>
  {#if attempt.solved !== undefined}
    <button class="primary" onclick={onnext}>{last ? t.outcome : t.next}</button>
  {/if}
</div>
<div class="controls">
  <Controls
    bind:line={() => attempt.line, (line) => (attempt = attempt.browse(line))}
    bind:orientation
  />
</div>

<style>
  /* So high that nothing moves when the button and a second line of text appear. */
  .message {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 3rem;
    margin-top: 0.5rem;
    /* The second click of a double click would mark a word of the next puzzle. */
    -webkit-user-select: none;
    user-select: none;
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

  [role='alert'] {
    color: var(--wrong);
  }

  .controls {
    display: flex;
    justify-content: flex-end;
  }
</style>
