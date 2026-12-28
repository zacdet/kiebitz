<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import { engine } from '../engine';
  import deAftermath from '../i18n/de/aftermath';
  import de from '../i18n/de/exercise';
  import enAftermath from '../i18n/en/aftermath';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import type { AttemptMade } from '../progress/result';
  import Why from '../why/Why.svelte';
  import { Attempt, type AfterWrongMove } from './attempt';
  import ChoiceButtons from './ChoiceButtons.svelte';
  import type { Demo } from './demo';
  import DemoBoard from './DemoBoard.svelte';
  import type { Puzzle } from './puzzle';
  import { Solving } from './solving';

  interface Props {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    /** What comes after a wrong move. */
    after: AfterWrongMove;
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

  let {
    puzzle,
    after,
    about,
    demo,
    practised,
    notKept,
    last = false,
    onresult,
    onnext,
  }: Props = $props();

  const t = $derived(texts({ de, en }));
  const aftermathTexts = $derived(texts({ de: deAftermath, en: enAftermath }));

  let attempt = $state.raw(untrack(() => Attempt.at(puzzle, practised, after)));
  let orientation = $state(untrack(() => attempt.player));

  const solving = new Solving(
    untrack(() => attempt),
    engine,
    {
      onchange: (next) => (attempt = next),
      onresult: (made) => {
        const { id, rating, deviation, area } = puzzle;
        onresult({ puzzle: { id, rating, deviation, area }, ...made });
      },
    },
  );

  onMount(() => {
    solving.start();
    return () => solving.end();
  });

  const message = $derived.by(() => {
    const { cost, solved, status, why } = attempt;
    if (cost) return aftermathTexts[cost];
    if (status === 'find') return attempt.player === 'white' ? t.findForWhite : t.findForBlack;
    if (status !== 'solution') return t[status];
    if (why?.gain) return solved ? t[why.gain] : `${t.solution}: ${t[why.gain]}`;
    return solved ? t.solved : t.solution;
  });

  /** What stands in the place of the reason as long as there is nothing to explain. */
  const before = $derived.by(() => {
    if (attempt.awaitsReason) return t.checksReason;
    return attempt.shows ? aftermathTexts[attempt.shows] : about;
  });

  /** Whether the player looks at the demo. The puzzle waits until that is over. */
  let showsDemo = $state(false);

  function showDemo() {
    showsDemo = true;
    solving.leave();
    beginPage();
  }

  function goOn() {
    showsDemo = false;
    solving.comeBack();
    beginPage();
  }
</script>

{#if demo && showsDemo}
  <DemoBoard {demo} {about} onleave={goOn} />
{/if}
<!-- It stays there even behind the demo, and with it whatever the player has drawn. -->
<div hidden={showsDemo}>
  <!-- The solution waits for a player who draws. -->
  <Board
    position={attempt.line.position}
    lastMove={attempt.line.lastMove}
    {orientation}
    canMove={attempt.canMove}
    marks={attempt.marks}
    onmove={(move) => solving.play(move)}
    ondraw={() => solving.draw()}
  />
  <div class="rows">
    <div class={{ message: true, tight: notKept }}>
      <p
        role="status"
        class={{
          right: attempt.solved === true || attempt.status === 'found',
          wrong: attempt.status === 'failed',
        }}
      >
        {message}
      </p>
      {#if notKept}
        <p role="alert">{t.notKept}</p>
      {/if}
    </div>
    {#if after === 'search'}
      <div class="choices">
        <ChoiceButtons
          choices={attempt.choices}
          onownmove={() => solving.replay()}
          onhint={() => solving.hint()}
          onreveal={() => solving.reveal()}
        />
      </div>
    {/if}
    {#if attempt.solved !== undefined}
      <button class="primary" onclick={onnext}>{last ? t.outcome : t.next}</button>
    {/if}
    <div class="why">
      <Why why={attempt.why} {before} />
      {#if demo && attempt.solved === undefined}
        <button onclick={showDemo}>{t.demo}</button>
      {/if}
    </div>
    <div class="steps">
      <!-- Behind the demo, it must not get the keys. -->
      {#if !showsDemo}
        <Controls
          bind:line={() => attempt.line, (line) => solving.browse(line)}
          onward={attempt.onward}
          bind:orientation
        />
      {/if}
    </div>
  </div>
</div>

<style>
  /* Two rows: what there is to say, with the buttons that go on from here, and the reason next to the
     arrows. Below a certain width these need more than that. */
  .rows {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 0.5rem;
    margin-top: 0.5rem;
    /* The second click of a double click would mark a word of the next puzzle. */
    -webkit-user-select: none;
    user-select: none;
  }

  /* So high that nothing moves when the button and a second line of text appear. */
  .message {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    min-height: 3rem;
  }

  /* Here the first row ends. */
  .rows::before {
    order: 1;
    width: 100%;
    content: '';
  }

  .why {
    display: flex;
    flex: 1;
    order: 2;
    justify-content: space-between;
    -webkit-user-select: text;
    user-select: text;
  }

  /* With large letters, the arrows get as narrow as the page. */
  .steps {
    display: flex;
    order: 4;
    justify-content: flex-end;
    min-width: 0;
    margin-left: auto;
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

  .why button {
    padding: 0 0.5rem;
  }

  /* Next to the arrows, the longest reason would need more than two lines. So it stands above them,
     and what the player can ask for takes its place. */
  @container (width < 33rem) {
    .why {
      flex-basis: 100%;
    }

    .choices {
      order: 3;
    }
  }

  /* On a phone these get a row of their own. It is the last one, so that there is no gap between the
     others as long as the player has not made a wrong move. */
  @container (width < 25rem) {
    .choices {
      flex-basis: 100%;
      order: 5;
    }
  }

  /* On a phone with large letters, the button gets a row of its own, below the text: wherever the
     letters leave less room than ordinary ones do on the smallest phone, which is 320 pixels wide.
     The button for the demo stands in that row until there is a result, so nothing moves here
     either. */
  @container (width < 18.5rem) {
    .rows {
      display: grid;
      grid-template:
        'message' minmax(2.5rem, auto)
        'button' 2.75rem
        'why' auto
        'steps' auto
        'choices' auto / minmax(0, 1fr);
    }

    .rows::before,
    .why {
      display: contents;
    }

    .message {
      grid-area: message;
      min-height: 0;
      padding: 0.5rem 0;
    }

    .rows button {
      grid-area: button;
      justify-self: end;
    }

    .why > :global(p) {
      grid-area: why;
    }

    .steps {
      grid-area: steps;
      margin: 0;
    }

    .choices {
      grid-area: choices;
    }
  }

  /* Then the longest message needs two lines … */
  @container (width < 17rem) {
    .rows {
      grid-template-rows: minmax(4rem, auto) 2.75rem;
    }
  }

  /* … and then most reasons need three. */
  @container (width < 12rem) {
    .why > :global(p) {
      min-height: 3lh;
    }
  }
</style>
