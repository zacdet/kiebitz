<script lang="ts">
  import type { NormalMove } from 'chessops/types';
  import { untrack } from 'svelte';
  import { on } from 'svelte/events';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import type { AttemptMade } from '../progress/result';
  import Why from '../why/Why.svelte';
  import { Attempt } from './attempt';
  import type { Demo } from './demo';
  import DemoBoard from './DemoBoard.svelte';
  import type { Puzzle } from './puzzle';

  interface Props {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    /** What it is about, if the player may know that beforehand. */
    about?: string;
    /** An example of that. The player can ask for it until there is a result. */
    demo?: Demo;
    /** The themes that the player practises, if any. The app names these first. */
    practised?: readonly string[];
    /** Whether there are results that could not be kept so far, from this puzzle or another. */
    notKept: boolean;
    /** Whether the outcome of the round comes next, and not another puzzle. */
    last?: boolean;
    onresult: (attempt: AttemptMade) => void;
    onnext: () => void;
  }

  let { puzzle, about, demo, practised, notKept, last = false, onresult, onnext }: Props = $props();

  /** How long the board waits before it goes on by itself, in milliseconds. */
  const pauses: Partial<Record<Attempt['phase'], number>> = {
    opponent: 600,
    over: 1000,
    solution: 1200,
  };
  /** The same where it shows why the solution works: there is more to look at, and to read. */
  const pauseForMotif = 3000;

  const t = $derived(texts({ de, en }));

  let attempt = $state.raw(untrack(() => Attempt.at(puzzle, practised)));
  let orientation = $state(untrack(() => attempt.player));

  /** What the solution brings, as soon as it is on the board. */
  const gain = $derived(attempt.why?.gain);

  const message = $derived.by(() => {
    if (attempt.solved === undefined) {
      return attempt.player === 'white' ? t.findForWhite : t.findForBlack;
    }
    if (gain) return attempt.solved ? t[gain] : `${t.solution}: ${t[gain]}`;
    return attempt.solved ? t.solved : t.failed;
  });

  /** When the player asked for the demo. The puzzle waits until it is over. */
  let asked = $state<number>();

  // Only another pause starts it again, so the opponent does not wait for a player who browses.
  const pause = $derived.by(() => {
    if (asked !== undefined) return undefined;
    return attempt.motif ? pauseForMotif : pauses[attempt.phase];
  });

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

  function showDemo() {
    asked = performance.now();
    beginPage();
  }

  function goOn() {
    // The time with the demo does not count.
    if (begin !== undefined) begin += performance.now() - asked!;
    asked = undefined;
    beginPage();
  }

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

{#if demo && asked !== undefined}
  <DemoBoard {demo} {about} onover={goOn} />
{/if}
<!-- It stays there even behind the demo, and with it whatever the player has drawn. -->
<div hidden={asked !== undefined}>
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
    <div class={{ tight: notKept }}>
      <p
        role="status"
        class={{ right: attempt.solved === true, wrong: attempt.solved === false && !gain }}
      >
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
  <div class="bottom">
    <div class="why">
      <Why why={attempt.why} before={about} />
      {#if demo && attempt.solved === undefined}
        <button onclick={showDemo}>{t.demo}</button>
      {/if}
    </div>
    <!-- Behind the demo, it must not get the keys. -->
    {#if asked === undefined}
      <Controls
        bind:line={() => attempt.line, (line) => (attempt = attempt.browse(line))}
        bind:orientation
      />
    {/if}
  </div>
</div>

<style>
  /* So high that nothing moves when the button and a second line of text appear. */
  .message {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 3rem;
    margin-top: 0.5rem;
    /* The second click of a double click would mark a word of the next puzzle. */
    -webkit-user-select: none;
    user-select: none;
  }

  p {
    margin: 0;
  }

  /* So that the warning has room below two lines of text */
  .tight {
    font-size: 0.875rem;
    line-height: 1rem;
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
    display: flex;
    flex: 1 1 16.75rem;
    justify-content: space-between;
  }

  .why button {
    padding: 0 0.5rem;
  }
</style>
