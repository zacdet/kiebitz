<script lang="ts" module>
  import { isWebsite } from '../platform';
  import { dialogs, progress } from '../progress';
  import { GameFile } from './game-file';
  import type { Heights } from './LongList.svelte';

  /**
   * Which files the dialog offers. An iPhone does not know the ending `.pgn`, so with nothing else,
   * nobody could pick such a file there. The second one stands for any file. The Mac app knows the
   * ending and only offers those.
   */
  const offered = isWebsite ? '.pgn,application/octet-stream' : '.pgn';

  // All of this is there as long as the app is open. So whoever comes back from one of the games can
  // go on with the others.
  /** The file that the player has chosen last. */
  let latest: Blob | undefined;
  /** Its games or, if there are none, what there is to say about it. */
  let found = $state.raw<GameFile | 'reading' | 'noGames' | 'notRead'>();
  /** How high its list is */
  let heights = $state.raw<Heights>();
  /** The game that the player has opened last, and how far down in the window it was then */
  let opened: { i: number; top: number } | undefined;

  async function chooseFile() {
    // This has to come first. Browsers only open the dialog right after a click.
    const chosen = await dialogs.choose(offered);
    if (!chosen) return;
    latest = chosen;
    found = 'reading';
    heights = opened = undefined;
    const file = await GameFile.open(chosen, progress.rest).catch(() => 'notRead' as const);
    // By now, they may have chosen another one.
    if (latest === chosen) found = file === 'notRead' || file.count > 0 ? file : 'noGames';
  }

  /** If that fails, somebody has moved or changed the file meanwhile. */
  function readOr<T>(file: GameFile, reading: Promise<T>): Promise<T | undefined> {
    return reading.catch(() => {
      if (found === file) found = 'notRead';
      return undefined;
    });
  }
</script>

<script lang="ts">
  import type { Color } from 'chessops/types';
  import { onMount, tick } from 'svelte';
  import { engine } from '../engine';
  import { dateWriter } from '../i18n/date';
  import de from '../i18n/de/read-in';
  import en from '../i18n/en/read-in';
  import { language, texts } from '../i18n/language.svelte';
  import { scrollerOf } from '../page';
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import GameInFile from './GameInFile.svelte';
  import LongList from './LongList.svelte';
  import type { ReadableGame } from './pgn';
  import { entriesFrom, idOf, namesIn } from './read-in';
  import { suitableFor } from './suitable';

  const t = $derived(texts({ de, en }));
  const writeDate = $derived(dateWriter(language.current));

  const file = $derived(typeof found === 'object' ? found : undefined);
  /** Whether there is a file, as far as the app knows. Then the games in it count, and no button more. */
  const isChosen = $derived(!!file || found === 'reading');
  let choosing = $state<HTMLElement>();

  // It is another button then, and the keyboard has to stay there.
  $effect.pre(() => {
    void isChosen;
    if (!choosing?.contains(document.activeElement)) return;
    void tick().then(() => choosing?.querySelector('button')?.focus({ preventScroll: true }));
  });

  /** What the player calls themselves elsewhere, as far as the app has found out. */
  let names = $state.raw<ReadonlySet<string>>(new Set());
  const looking = lookAtPlayer();
  let isThere = true;

  onMount(() => {
    // Many games take a lot of memory, and so does the engine. Nobody needs it here.
    engine.unload();
    if (opened) {
      // Whoever comes back from a game finds it where they have opened it, and also goes on from
      // there without a mouse.
      scrollerOf(document.body).scrollBy(0, topOf(opened.i) - opened.top);
      lineOf(opened.i)?.querySelector('button')?.focus({ preventScroll: true });
      opened = undefined;
    }
    return () => (isThere = false);
  });

  /** Finds out what the player calls themselves, and how strong they are, from all of their games. */
  async function lookAtPlayer(): Promise<{ strength: number; isAll: boolean }> {
    const list = progress.games.list();
    const results = await progress.resultsKeptOrNot();
    const { games, isAll } = await list;
    names = namesIn(games);
    return { strength: suitableFor(results, games).strength, isAll };
  }

  /** The line of a game, as long as the list has one for it, and how far down in the window it is. */
  const lineOf = (i: number) => document.querySelector(`[aria-posinset="${i + 1}"]`);
  const topOf = (i: number) => lineOf(i)?.getBoundingClientRect().top ?? 0;

  /** Finds out what the list says about some of the games. */
  const lookAt = (file: GameFile, games: readonly number[], signal: AbortSignal) =>
    readOr(file, Promise.all(games.map((i) => file.seen(i) ?? file.look(i, signal))));

  /** From now on, this is one of the games of the player, and they have been this side in it. */
  async function open(i: number, game: ReadableGame, side: Color) {
    const from = found;
    let player = await looking;
    // If the app could not read all of their games, it may be able to now.
    if (!player.isAll) player = await lookAtPlayer();
    const id = idOf(game);
    await progress.games.keep(id, entriesFrom(game, side, player.strength));
    // By now, the player may have left or chosen another file.
    if (!isThere || found !== from) return;
    opened = { i, top: topOf(i) };
    location.hash = `#games/${id}`;
  }
</script>

<div class="look">
  {#if !isChosen}
    <p>{t.choose}</p>
    <Box>
      <BoxRow>{t.lichess}</BoxRow>
      <BoxRow>{t.chessCom}</BoxRow>
    </Box>
  {/if}
  <p>{t.onlyOpened}</p>
  <div class="choosing" bind:this={choosing}>
    <p role="status">
      {#if typeof found === 'string'}
        {t[found]}
      {:else if found}
        {t.games}: {found.count}
      {/if}
    </p>
    {#if isChosen}
      <GreyButton onclick={chooseFile}>{file ? t.otherFile : t.chooseFile}</GreyButton>
    {:else}
      <MainButton onclick={chooseFile}>{t.chooseFile}</MainButton>
    {/if}
  </div>
</div>
{#if file}
  <LongList
    items={[...Array(file.count).keys()]}
    key={(i) => i}
    prepare={(games, signal) => lookAt(file, games, signal)}
    bind:heights
    isBox
  >
    {#snippet row(i)}
      {const game = $derived(file.seen(i))}
      {#if game}
        <GameInFile
          {game}
          {names}
          {writeDate}
          isFirst={i === 0}
          isLast={i === file.count - 1}
          read={() => readOr(file, file.read(i))}
          onopen={(whole, side) => open(i, whole, side)}
        />
      {/if}
    {/snippet}
  </LongList>
{/if}

<style>
  /* As wide as the list */
  .look {
    max-width: 38.5rem;
    margin: auto;
  }

  p {
    margin: 0.5rem 0.875rem 0;
  }

  .choosing {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-top: 0.875rem;
  }

  .choosing > :global(:last-child) {
    margin-left: auto;
  }

  [role='status'] {
    margin-top: 0;
    font-weight: 600;
  }
</style>
