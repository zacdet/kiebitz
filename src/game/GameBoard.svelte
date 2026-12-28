<script lang="ts" module>
  import type { Choice } from './begin';
  import { Playing, type Scene } from './playing';

  // All of this is there as long as the app is open. So a player can look at something else, and the
  // game waits for them.
  let playing: Playing | undefined;
  /** What there is to see of the game that goes on, or that has just ended. */
  let scene = $state.raw<Scene>();
  /** What the player has chosen for it, or for the next one. */
  let choice = $state.raw<Choice>({ opponent: 1, colour: 'white' });
  /** The player wants to resign, and still has to say that they are sure. */
  let isAsking = $state(false);
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { addressOf } from '../analysis/address';
  import Board from '../board/Board.svelte';
  import { Line } from '../board/line';
  import { engine } from '../engine';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import { progress } from '../progress';
  import { newId } from '../progress/id';
  import { assess } from '../rating/rating';
  import { beginGame } from './begin';
  import { opponents } from './opponents';
  import { describeGame } from './wording';

  const colours = ['white', 'black', 'random'] as const;

  /** How long a game waits for the storage at most, in milliseconds. */
  const PATIENCE = 1000;

  const t = $derived(texts({ de, en }));

  /** They are read long before the player begins, so usually the game does not wait for them. */
  const results = progress.resultsKeptOrNot();
  let isThere = true;

  const game = $derived(scene?.game);
  const line = $derived(game?.line ?? Line.fromStart());
  const orientation = $derived(
    game?.beginning.player ?? (choice.colour === 'black' ? 'black' : 'white'),
  );
  const words = $derived.by(() => {
    if (isAsking) return t.sure;
    return scene?.isStuck ? t.noEngine : game && describeGame(game, t);
  });

  onMount(() => {
    playing?.start();
    return () => {
      isThere = isAsking = false;
      playing?.leave();
    };
  });

  async function begin() {
    // They only say how strong the player is. If the storage hangs, it is as if there were none.
    const none = new Promise<[]>((done) => setTimeout(() => done([]), PATIENCE));
    const { overall } = assess(await Promise.race([results, none]));
    // Another click may have begun it, or the player has left.
    if (playing || !isThere) return;
    playing = new Playing(beginGame(choice, newId(), overall.rating), engine, (latest) => {
      scene = latest;
      // The opponent may have ended the game before the player has answered.
      if (latest.game.end) isAsking = false;
    });
    playing.start();
    beginPage();
  }

  /** Asks whether the player is sure, or takes the question back. */
  function toggleQuestion({ detail }: MouseEvent) {
    // The second click of a double click is not meant for the other button in the same place.
    if (detail < 2) isAsking = !isAsking;
  }

  function resign() {
    playing!.resign();
    beginPage();
  }

  function playAgain() {
    playing = scene = undefined;
    beginPage();
  }
</script>

<div class="layout">
  <div class="board">
    <Board
      position={line.position}
      lastMove={line.lastMove}
      {orientation}
      canMove={game?.turn === 'player'}
      onmove={(move) => {
        isAsking = false;
        playing!.play(move);
      }}
    />
  </div>
  <div class="rest">
    {#if !game}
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
      <button class="primary" onclick={begin}>{t.begin}</button>
    {:else}
      <p role="status">{words}</p>
      <!-- They keep their places, and what cannot be undone is never where the mouse already is. -->
      <div class="choices">
        {#if isAsking}
          <button onclick={resign}>{t.yes}</button>
        {:else}
          <button disabled={!game.canTakeBack} onclick={() => playing!.takeBack()}>
            {t.takeBack}
          </button>
        {/if}
        <button class={{ none: game.end }} onclick={toggleQuestion}>
          {isAsking ? t.goOn : t.resign}
        </button>
      </div>
      {#if game.end}
        <div class="next">
          <button class="primary" onclick={playAgain}>{t.again}</button>
          <a href={addressOf(line.position)}>{t.analyse}</a>
        </div>
      {:else if scene?.isStuck}
        <button class="primary" onclick={() => playing!.retry()}>{t.retry}</button>
      {/if}
    {/if}
  </div>
</div>

<style>
  /* Where these parts go and how much room they get depends on the window. GamePage.svelte sees to
     that. */
  .layout {
    display: grid;
    grid-template: var(--places);
  }

  .board {
    grid-area: board;
    align-self: start;
  }

  .rest {
    grid-area: rest;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: var(--apart);
  }

  h2 {
    margin: 0 0 -0.25rem;
    font-size: 0.875rem;
    font-weight: 400;
    line-height: 1.25;
    color: var(--quiet);
  }

  /* So high that nothing below it moves when the game ends with a second line of text */
  p {
    align-content: center;
    min-height: 3rem;
    margin: 0;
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

  .choices button {
    flex: 1;
    min-height: 2.75rem;
    color: var(--ink);
    background: var(--press);
  }

  /* In the colour in which the board shows the last move */
  .choices [aria-pressed='true'] {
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

  .next a {
    line-height: 2.75rem;
    color: var(--quiet);
  }

  .none {
    visibility: hidden;
  }

  @media (forced-colors: active) {
    .choices button {
      border: 1px solid;
    }

    .choices [aria-pressed='true'] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
