<script lang="ts">
  import type { Color } from 'chessops/types';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/read-in';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/read-in';
  import { language, texts } from '../i18n/language.svelte';
  import { beginClicks } from '../page';
  import { answerOr } from '../progress/patience';
  import { linesFor } from './file-wording';
  import type { Listed } from './game-file';
  import { sideOf } from './read-in';
  import Row from './Row.svelte';

  interface Props {
    game: Listed;
    /** What the player calls themselves elsewhere, as far as the app knows */
    names: ReadonlySet<string>;
    /** Opens the game for whoever was this side. */
    onopen: (side: Color) => Promise<void>;
  }

  let { game, names, onopen }: Props = $props();

  const t = $derived(texts({ de: { file: de, game: deGame }, en: { file: en, game: enGame } }));
  const lines = $derived(linesFor(game, t, language.current));
  const sides = ['white', 'black'] as const;
  const id = $props.id();

  /** The app wants to know which side the player was. */
  let isAsking = $state(false);
  let answer = $state<Color>();
  let isOpening = $state(false);
  let notKept = $state(false);

  /** Until the player answers, it is the one with a name of theirs. */
  const side = $derived(answer ?? sideOf(game.source, names));

  function ask() {
    isAsking = !isAsking;
    // Otherwise, a double click would take the question away again.
    beginClicks();
  }

  /** As long as the storage does not answer, the game stays closed, and the player hears about it. */
  async function open() {
    isOpening = true;
    const opening = onopen(side!);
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
  <Row {lines} expanded={isAsking} onclick={ask} />
{/if}
{#if isAsking}
  <div role="group" aria-labelledby={id}>
    <h3 {id}>{t.file.side}</h3>
    <div class="sides">
      {#each sides as one (one)}
        <button aria-pressed={side === one} onclick={() => (answer = one)}>
          {#if game.source[one]}<span>{game.source[one]}</span>{/if}
          <span class={{ quiet: game.source[one] }}>{t.game[one]}</span>
        </button>
      {/each}
    </div>
    <button class="primary" disabled={!side || isOpening} onclick={open}>{t.file.open}</button>
    {#if notKept}<p role="alert">{t.game.notKept}</p>{/if}
  </div>
{/if}

<style>
  [role='group'] {
    padding: 0.25rem 0 1rem;
  }

  h3 {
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
</style>
