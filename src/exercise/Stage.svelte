<!-- How every exercise looks, also while it loads and as an example: the board, and next to it or below
     it what there is to say and to press. Everything has its place from the start, so nothing ever moves. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import BoardAndText from '../parts/BoardAndText.svelte';

  interface Props {
    board: Snippet;
    /** What the player has to do, or how it went */
    message?: Snippet;
    /** The main button, or the place for it */
    next?: Snippet;
    reason?: Snippet;
    /** What the player can ask for */
    choices?: Snippet;
    steps?: Snippet;
    /** There is never anything to ask for. On a phone, that leaves more room to the board. */
    isShort?: boolean;
  }

  let { board, message, next, reason, choices, steps, isShort = false }: Props = $props();

  // As much as fits into the rows below, see there.
  const below = $derived({ wide: 7.375, narrow: 7.25, phone: isShort ? 8.875 : 11.25 });

  /** An example has nothing to ask for, but the place for it stays. */
  const isExample = $derived(!isShort && !choices);
</script>

<div class={{ look: true, exercise: true, short: isShort, example: isExample }}>
  <BoardAndText {below} {board}>
    {#snippet text()}
      <div class="around">
        <div class="rows">
          <div class="message">{@render message?.()}</div>
          <div class="reason">{@render reason?.()}</div>
          {#if !isShort}<div class="choices">{@render choices?.()}</div>{/if}
          <div class="next">{@render next?.()}</div>
          <div class="steps">{@render steps?.()}</div>
        </div>
      </div>
    {/snippet}
  </BoardAndText>
</div>

<style>
  /* In a narrow window, the letters are larger, unless it is so low that they would take the room from
     the board. With a finger, the buttons are larger as well, and that comes first. */
  @media (min-aspect-ratio: 7/10) and (not (pointer: coarse)) {
    .exercise {
      font-size: 0.8125rem;
    }
  }

  .around {
    container-type: inline-size;
  }

  /* On a phone and beside the board. The numbers add up to what is reserved above: 6 + 42 + 2 + three
     lines + 4 + 30 + 6 + 30 pixels. */
  .rows {
    display: grid;
    grid-template:
      'message message' minmax(2.625rem, auto)
      'reason reason' auto
      'choices choices' auto
      'steps next' auto / auto minmax(0, 1fr);
    column-gap: 0.75rem;
    align-items: center;
    padding-top: 0.375rem;
    line-height: 1.3;
    /* The second click of a double click would mark a word of the next puzzle. */
    -webkit-user-select: none;
    user-select: none;
  }

  .message {
    grid-area: message;
    min-width: 0;
  }

  .next {
    grid-area: next;
    justify-self: end;
  }

  .reason {
    --lines: 3;
    grid-area: reason;
    align-self: start;
    padding: 0.125rem 0 0.25rem;
    -webkit-user-select: text;
    user-select: text;
  }

  .choices {
    grid-area: choices;
    min-height: 1.875rem;
    margin-bottom: 0.375rem;
  }

  .steps {
    grid-area: steps;
    min-width: 0;
    min-height: 1.875rem;
  }

  /* Beside the board, the main button follows right after the steps. */
  @media (width >= 40rem) {
    .next {
      justify-self: start;
    }
  }

  /* Below a board that is wide enough, there are only three rows: 4 + 42 + 2 + two lines + 4 + 30. */
  @container (width >= 26rem) {
    .rows {
      grid-template:
        'message next' minmax(2.625rem, auto)
        'reason reason' auto
        'choices steps' auto / minmax(0, 1fr) auto;
      padding-top: 0.25rem;
    }

    .reason {
      --lines: 2;
    }

    .next {
      justify-self: end;
    }

    .choices {
      margin-bottom: 0;
    }

    .steps {
      grid-column: 2;
      justify-self: end;
    }
  }

  /* Here, there is no room for a third line, and nobody needs one. */
  @container (24rem <= width < 26rem) {
    .short .rows {
      padding-top: 0.25rem;
    }

    .short .reason {
      --lines: 2;
    }
  }

  /* With a finger, the main button has no room beside the steps. */
  @media (pointer: coarse) {
    .rows {
      padding-top: 0.25rem;
    }

    .reason {
      padding: 0 0 0.125rem;
    }

    .message,
    .next,
    .choices,
    .steps {
      min-height: 2.75rem;
    }

    .message {
      align-content: center;
    }

    @container (20.5rem <= width < 26rem) {
      .rows {
        grid-template:
          'message next' auto
          'reason reason' auto
          'choices choices' auto
          'steps steps' auto / minmax(0, 1fr) auto;
      }

      .choices {
        margin-bottom: 0.25rem;
      }

      /* An example says more, and has fewer steps. So with a finger, the button goes beside them. */
      .example .rows {
        grid-template:
          'message message' auto
          'reason reason' auto
          'choices choices' auto
          'steps next' auto / auto minmax(0, 1fr);
      }
    }

    @container (width >= 26rem) {
      .example .message {
        grid-column: 1 / -1;
      }

      .example .next {
        grid-area: choices;
        justify-self: start;
      }
    }
  }

  /* Here, it has a row of its own in any case. */
  @container (width < 20.5rem) {
    .rows {
      grid-template:
        'message' minmax(2.625rem, auto)
        'reason' auto
        'choices' auto
        'steps' auto
        'next' auto / minmax(0, 1fr);
    }

    .next {
      justify-self: start;
      margin-top: 0.375rem;
    }
  }

  /* On a phone with large letters, the longest texts need more lines. */
  @container (width < 14rem) {
    .rows {
      grid-template-rows: minmax(4lh, auto);
    }

    .reason {
      --lines: 4;
    }
  }
</style>
