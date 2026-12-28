<script lang="ts" module>
  import { engine } from '../engine';
  import { progress } from '../progress';
  import type { Choice } from './begin';
  import { Table, type View } from './table';

  /** How long the page and a new game wait for the storage at most, in milliseconds. */
  const PATIENCE = 1000;

  // All of this is there as long as the app is open. So a player can look at something else, and the
  // game waits for them.
  /** What there is to see of the game that goes on, that waits, or that has just ended. */
  let view = $state.raw<View>();
  /** What the player has chosen for it, or for the next one. */
  let choice = $state.raw<Choice>({ opponent: 1, colour: 'white' });
  /** The player wants to end the game, and still has to say that they are sure. */
  let isAsking = $state(false);
  let notKept = $state(false);

  const table = new Table(progress.games, engine, (latest) => {
    // The question was about another game, or this one has ended before the player has answered.
    if (latest?.id !== view?.id || latest?.game.end) isAsking = false;
    view = latest;
    void checkStorage();
  });
  /** The latest look at what the storage has. */
  let looking = Promise.resolve();

  /** Whether the latest step is kept. If the storage does not answer in time, it is not, so far. */
  async function checkStorage() {
    const written = progress.games.catchUp().then(() => true);
    if (!(await answerOr(written, false))) notKept = true;
    await written;
    notKept = progress.games.notKept;
  }

  /** This has to come first. It finds the game that the player has not finished yet. */
  export function look(): Promise<void> {
    looking = table.look();
    return answerOr(looking, undefined);
  }

  /** What the storage answers or, if it hangs, what to go on with. */
  const answerOr = <T,>(answer: Promise<T>, otherwise: T): Promise<T> =>
    Promise.race([answer, new Promise<T>((done) => setTimeout(() => done(otherwise), PATIENCE))]);
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { addressOf } from '../analysis/address';
  import Board from '../board/Board.svelte';
  import { Line } from '../board/line';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import { newId } from '../progress/id';
  import { assess } from '../rating/rating';
  import { beginGame } from './begin';
  import Layout from './Layout.svelte';
  import { opponents } from './opponents';
  import { describeGame, describeWaiting } from './wording';

  const colours = ['white', 'black', 'random'] as const;

  const t = $derived(texts({ de, en }));

  /** They are read long before the player begins, so usually the game does not wait for them. */
  const results = progress.resultsKeptOrNot();
  let isThere = true;
  let isBeginning = false;

  const game = $derived(view?.game);
  const line = $derived(game?.line ?? Line.fromStart());
  const orientation = $derived(
    game?.beginning.player ?? (choice.colour === 'black' ? 'black' : 'white'),
  );
  const words = $derived.by(() => {
    if (!view) return '';
    if (view.isWaiting) return isAsking ? t.sureNew : describeWaiting(view.game, t);
    if (isAsking) return t.sure;
    return view.isStuck ? t.noEngine : describeGame(view.game, t);
  });

  onMount(() => {
    table.sitDown();
    return () => {
      isThere = isAsking = false;
      table.leave();
    };
  });

  async function begin() {
    // Another click may have begun it.
    if (isBeginning) return;
    isBeginning = true;
    const lot = newId();
    // The results only say how strong the player is. If the storage hangs, it is as if there were
    // none.
    const [kept] = await Promise.all([answerOr(results, []), answerOr(looking, undefined)]);
    isBeginning = false;
    // The player may have left, or there is a game that is not over yet.
    if (view || !isThere) return;
    table.begin(newId(), beginGame(choice, lot, assess(kept).overall.rating));
    beginPage();
  }

  /** The player is done with this game. There may be another one that is not over yet. */
  function clear() {
    table.clear();
    void look();
  }

  /** Asks whether the player is sure, or takes the question back. */
  function toggleQuestion({ detail }: MouseEvent) {
    // The second click of a double click is not meant for the other button in the same place.
    if (detail < 2) isAsking = !isAsking;
  }

  /** After this, something else is where the mouse is. */
  function change(what: () => void) {
    what();
    beginPage();
  }
</script>

<svelte:window onfocus={look} />

<Layout>
  {#snippet board()}
    <Board
      position={line.position}
      lastMove={line.lastMove}
      {orientation}
      canMove={game?.turn === 'player' && !view?.isWaiting}
      onmove={(move) => {
        isAsking = false;
        table.play(move);
      }}
    />
  {/snippet}
  {#snippet rest()}
    {#if !view}
      <h2 id="opponents">{t.opponents}</h2>
      <div class="choices" role="group" aria-labelledby="opponents">
        {#each opponents, i}
          {const number = i + 1}
          <button
            aria-label="{t.opponent} {number}"
            aria-pressed={number === choice.opponent}
            onclick={() => (choice = { ...choice, opponent: number })}
          >
            {number}
          </button>
        {/each}
      </div>
      <h2 id="colours">{t.colour}</h2>
      <div class="choices colours" role="group" aria-labelledby="colours">
        {#each colours as colour (colour)}
          <button
            aria-pressed={colour === choice.colour}
            onclick={() => (choice = { ...choice, colour })}
          >
            {t[colour]}
          </button>
        {/each}
      </div>
    {:else}
      <div class={{ message: true, tight: notKept }}>
        <p role="status">{words}</p>
        {#if notKept}<p role="alert">{t.notKept}</p>{/if}
      </div>
      <!-- They keep their places, and what cannot be undone is never where the mouse already is. -->
      <div class="choices">
        {#if view.isWaiting}
          {#if isAsking}
            <button onclick={() => change(() => table.abandon())}>{t.abandon}</button>
          {:else}
            <button class="primary" onclick={() => change(() => table.goOn())}>
              {t.goOnWithGame}
            </button>
          {/if}
          <button onclick={toggleQuestion}>{isAsking ? t.keep : t.newGame}</button>
        {:else}
          {#if isAsking}
            <button onclick={() => change(() => table.resign())}>{t.yes}</button>
          {:else}
            <button disabled={!view.game.canTakeBack} onclick={() => table.takeBack()}>
              {t.takeBack}
            </button>
          {/if}
          {#if view.game.end}
            <a href={addressOf(line.position)}>{t.analyse}</a>
          {:else}
            <button onclick={toggleQuestion}>{isAsking ? t.goOn : t.resign}</button>
          {/if}
        {/if}
      </div>
    {/if}
    <div class="next">
      {#if !view}
        <button class="primary" onclick={begin}>{t.begin}</button>
        <!-- The game before could not even be abandoned. -->
        {#if notKept}<p role="alert">{t.notKept}</p>{/if}
      {:else if view.game.end}
        <button class="primary" onclick={() => change(clear)}>{t.again}</button>
      {:else if view.isStuck}
        <button class="primary" onclick={() => table.retry()}>{t.retry}</button>
      {/if}
      <a href="#games">{t.yourGames}</a>
    </div>
  {/snippet}
</Layout>

<style>
  h2 {
    margin: 0 0 -0.25rem;
    font-size: 0.875rem;
    font-weight: 400;
    line-height: 1.25;
    color: var(--quiet);
  }

  /* So high that nothing below it moves when the game ends with a second line of text */
  .message {
    align-content: center;
    min-height: 3rem;
  }

  p {
    margin: 0;
  }

  [role='alert'] {
    color: var(--wrong);
  }

  /* So there is room for both. */
  .tight {
    font-size: 0.875rem;
    line-height: 1rem;
  }

  .choices {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 0.25rem;
  }

  /* With large letters, there may not be room for all of them side by side on a phone. */
  .colours {
    display: flex;
    flex-wrap: wrap;
  }

  .choices button:not(.primary),
  .choices a {
    flex: 1;
    min-height: 2.75rem;
    color: var(--ink);
    background: var(--press);
  }

  .choices a {
    align-content: center;
    border-radius: 0.375rem;
    text-align: center;
    text-decoration: none;
  }

  /* In the colour in which the board shows the last move */
  .choices [aria-pressed='true']:not(.primary) {
    background: var(--range);
  }

  /* With large letters, the text needs a second line on a phone. */
  .primary,
  .primary:hover:enabled {
    padding-block: 0.75rem;
    line-height: 1.25;
    white-space: normal;
  }

  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  /* There it has only half of the width. */
  .choices .primary {
    padding-inline: 0.25rem;
  }

  /* It is always at the same place, whatever there is before it. */
  .next a {
    margin-left: auto;
    line-height: 2.75rem;
    color: var(--quiet);
  }

  @media (forced-colors: active) {
    .choices button,
    .choices a {
      border: 1px solid;
    }

    .choices [aria-pressed='true']:not(.primary) {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
