<script lang="ts">
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';
  import { on } from 'svelte/events';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { Attempt } from './attempt';
  import type { Puzzle } from './puzzle';

  interface Props {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    /** The attempt is over. How long the player took is in milliseconds. */
    onresult: (result: { solved: boolean; duration: number }) => void;
    onnext: () => void;
  }

  let { puzzle, onresult, onnext }: Props = $props();

  /** How long the board waits before it goes on by itself, in milliseconds. */
  const pauses: Partial<Record<Attempt['phase'], number>> = {
    opponent: 600,
    over: 1000,
    solution: 1200,
  };

  const t = $derived(texts({ de, en }));

  let attempt = $state.raw(untrack(() => Attempt.at(puzzle)));
  let orientation = $state(untrack(() => attempt.player));

  // On their own, because a new position clears what the player has drawn. New marks must not.
  const position = $derived(attempt.line.position);
  const lastMove = $derived(attempt.line.lastMove);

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

  /** When the player was first to move. */
  let begin: number | undefined;

  $effect(() => {
    if (attempt.phase === 'player') begin ??= performance.now();
  });

  function play(move: NormalMove) {
    const { solved } = attempt;
    attempt = attempt.play(move);
    if (solved === undefined && attempt.solved !== undefined) {
      onresult({ solved: attempt.solved, duration: Math.round(performance.now() - begin!) });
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
    {position}
    {lastMove}
    {orientation}
    canMove={attempt.canMove}
    marks={attempt.marks}
    onmove={play}
  />
</div>
<div class="message">
  <p role="status" class={{ right: attempt.solved === true, wrong: attempt.solved === false }}>
    {message}
  </p>
  {#if attempt.solved !== undefined}
    <button class="primary" onclick={onnext}>{t.next}</button>
  {/if}
</div>
<div class="controls">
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
    gap: 1rem;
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

  .controls {
    display: flex;
    justify-content: flex-end;
  }
</style>
