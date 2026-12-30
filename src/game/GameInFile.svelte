<script lang="ts">
  import type { Color } from 'chessops/types';
  import type { WriteDate } from '../i18n/date';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/read-in';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/read-in';
  import { texts } from '../i18n/language.svelte';
  import { beginClicks } from '../page';
  import { answerOr } from '../progress/patience';
  import { describeFlaw, linesFor } from './file-wording';
  import type { Listed } from './game-file';
  import type { FileGame, ReadableGame } from './pgn';
  import { sideOf } from './read-in';
  import Row from './Row.svelte';

  interface Props {
    game: Listed;
    /** What the player calls themselves elsewhere, as far as the app knows */
    names: ReadonlySet<string>;
    writeDate: WriteDate;
    /** Reads all of it, also the moves. Nothing comes if nobody can read the file any more. */
    read: () => Promise<FileGame | undefined>;
    /** Opens the game for whoever was this side. */
    onopen: (game: ReadableGame, side: Color) => Promise<void>;
  }

  let { game, names, writeDate, read, onopen }: Props = $props();

  const t = $derived(texts({ de: { file: de, game: deGame }, en: { file: en, game: enGame } }));
  const lines = $derived(linesFor(game, t, writeDate));
  const sides = ['white', 'black'] as const;
  const id = $props.id();

  /** All of the game, once the player wants to open it. The app asks then which side they were. */
  let whole = $state.raw<FileGame>();
  let answer = $state<Color>();
  let isOpening = $state(false);
  let notKept = $state(false);

  /** Until the player answers, it is the one with a name of theirs. */
  const side = $derived(answer ?? sideOf(game.source, names));

  async function ask() {
    // Otherwise, a double click would take the question away again.
    beginClicks();
    whole = whole ? undefined : await read();
  }

  /** As long as the storage does not answer, the game stays closed, and the player hears about it. */
  async function open(game: ReadableGame) {
    isOpening = true;
    const opening = onopen(game, side!);
    try {
      notKept = await answerOr(
        opening.then(() => false),
        true,
      );
      await opening;
    } finally {
      isOpening = notKept = false;
    }
  }
</script>

{#if game.failed}
  <Row {lines} />
{:else}
  <Row {lines} expanded={!!whole} onclick={ask} />
{/if}
{#if whole?.failed}
  <p role="alert" class="quiet flaw">{describeFlaw(whole.failed, t.file)}</p>
{:else if whole}
  {const readable = $derived(whole)}
  <div role="group" aria-labelledby={id}>
    <h2 {id}>{t.file.side}</h2>
    <div class="sides">
      {#each sides as one (one)}
        <button aria-pressed={side === one} onclick={() => (answer = one)}>
          {#if game.source[one]}<span>{game.source[one]}</span>{/if}
          <span class={{ quiet: game.source[one] }}>{t.game[one]}</span>
        </button>
      {/each}
    </div>
    <button class="primary" disabled={!side || isOpening} onclick={() => open(readable)}>
      {t.file.open}
    </button>
    {#if notKept}<p role="alert">{t.game.notKept}</p>{/if}
  </div>
{/if}

<style>
  [role='group'] {
    padding: 0.25rem 0 1rem;
  }

  h2 {
    margin: 0 0 0.25rem;
    font-size: 0.875rem;
    font-weight: 400;
    color: var(--quiet);
  }

  .sides {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.25rem;
    margin-bottom: 0.5rem;
  }

  .sides button {
    display: grid;
    align-content: center;
    min-height: 2.75rem;
    padding: 0.375rem 0.5rem;
    color: var(--ink);
    background: var(--press);
    overflow-wrap: anywhere;
  }

  /* In the colour in which the board shows the last move */
  .sides [aria-pressed='true'] {
    background: var(--range);
  }

  .quiet {
    font-size: 0.875rem;
  }

  /* It looks like a line of the row, which has this much room below its last one. */
  .flaw {
    margin: -0.375rem 0 0.375rem;
    color: var(--quiet);
  }
</style>
