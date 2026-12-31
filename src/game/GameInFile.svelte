<script lang="ts">
  import type { Color } from 'chessops/types';
  import type { WriteDate } from '../i18n/date';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/read-in';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/read-in';
  import { texts } from '../i18n/language.svelte';
  import { beginClicks } from '../page';
  import Choice from '../parts/Choice.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import { answerOr } from '../progress/patience';
  import { describeFlaw, rowFor } from './file-wording';
  import type { Listed } from './game-file';
  import GameRow from './GameRow.svelte';
  import type { FileGame, ReadableGame } from './pgn';
  import { sideOf } from './read-in';

  interface Props {
    game: Listed;
    /** What the player calls themselves elsewhere, as far as the app knows */
    names: ReadonlySet<string>;
    writeDate: WriteDate;
    /** Whether there is another one above it, or below it */
    isFirst: boolean;
    isLast: boolean;
    /** Reads all of it, also the moves. Nothing comes if nobody can read the file any more. */
    read: () => Promise<FileGame | undefined>;
    /** Opens the game for whoever was this side. */
    onopen: (game: ReadableGame, side: Color) => Promise<void>;
  }

  let { game, names, writeDate, isFirst, isLast, read, onopen }: Props = $props();

  const t = $derived(texts({ de: { file: de, game: deGame }, en: { file: en, game: enGame } }));
  /** Each side, with the name of who has played it, if the file says so */
  const sides = $derived(
    (['white', 'black'] as const).map((value) => {
      const [player, colour] = [game.source[value], t.game[value]];
      if (!player) return { value, label: colour };
      return { value, label: `${player} (${colour})`, name: `${player} ${colour}` };
    }),
  );

  /** All of the game, once the player wants to open it. The app asks then which side they were. */
  let whole = $state.raw<FileGame>();
  const its = $derived({ ...rowFor(game, t, writeDate), isFirst, isLast: isLast && !whole });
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
  <GameRow {...its} />
{:else}
  <GameRow {...its} expanded={!!whole} onclick={ask} />
{/if}
{#if whole?.failed}
  <p role="alert" class="more">{describeFlaw(whole.failed, t.file)}</p>
{:else if whole}
  {const readable = $derived(whole)}
  <div class="more">
    <p>{t.file.side}</p>
    <Choice
      name={t.file.side}
      options={sides}
      value={side}
      onchoose={(chosen) => (answer = chosen)}
    />
    <div class="open">
      <GreyButton disabled={!side || isOpening} onclick={() => open(readable)}>
        {t.file.open}
      </GreyButton>
      {#if notKept}<p role="alert">{t.game.notKept}</p>{/if}
    </div>
  </div>
{/if}

<style>
  .more {
    padding: 0 0.875rem 0.875rem;
  }

  p {
    margin: 0 0 0.375rem;
    color: var(--quiet);
  }

  .open {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    margin-top: 0.5rem;
  }

  .open p {
    margin: 0;
    color: var(--wrong);
  }
</style>
