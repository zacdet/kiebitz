<script lang="ts" module>
  import { engine } from '../engine';
  import { progress } from '../progress';
  import { answerOr } from '../progress/patience';
  import type { Choice } from './begin';
  import type { HaltChoice } from './playing';
  import { suitableFor } from './suitable';
  import { updated, type Summary } from './summary';
  import { Table, type View } from './table';

  // All of this is there as long as the app is open. So a player can look at something else, and the
  // game waits for them.
  /** What there is to see of the game that goes on, that waits, or that has just ended. */
  let view = $state.raw<View>();
  /** The colour that the player has chosen for it, or for the next one. */
  let colour = $state<Choice['colour']>('white');
  /** All games when the app could last read them, and what has ended here since. */
  let games: readonly Summary[] = [];
  /** All that it could read then, even if some are missing. Nothing until it has tried. */
  let readable = $state.raw<readonly Summary[]>();
  /** Whether it could not read all of them when it last tried. */
  let notRead = $state(false);
  /** Who suits the player in the next one, as far as the app has found out. */
  let suitable = $state.raw(suitableFor([], games));
  /** The player wants to end the game, and still has to say that they are sure. */
  let isAsking = $state(false);
  let notKept = $state(false);

  const table = new Table(progress.games, engine, (latest) => {
    // The question was about another game, or this one has ended before the player has answered.
    if (latest?.id !== view?.id || latest?.game.isOver) isAsking = false;
    const hasJustEnded = latest?.game.isOver && !view?.game.isOver;
    view = latest;
    void checkStorage();
    // By the next game, somebody else may suit the player. What the engine still finds about this
    // one changes nothing about that.
    if (hasJustEnded) void countIn(latest.id);
  });
  /** The latest look at what the storage has. */
  let looking: Promise<unknown> = Promise.resolve();

  /** Whether the latest step is kept. If the storage does not answer in time, it is not, so far. */
  async function checkStorage() {
    const written = progress.games.catchUp().then(() => true);
    if (!(await answerOr(written, false))) notKept = true;
    await written;
    notKept = progress.games.notKept;
  }

  async function assessPlayer(list: ReturnType<typeof progress.games.list>) {
    const results = await progress.resultsKeptOrNot();
    // The games may take longer. Until they come, those from before have to do.
    suitable = suitableFor(results, games);
    const latest = await list;
    notRead = !latest.isAll;
    readable = latest.games;
    // If some are missing, those from before still say more about the player.
    if (latest.isAll) games = latest.games;
    suitable = suitableFor(results, games);
  }

  /** The game that has just ended may count. All the others are still what they were. */
  async function countIn(id: string) {
    // Both at once. If the storage hangs after the first one, the other is on its way already.
    const [entries, results] = await Promise.all([
      progress.games.entriesOf(id),
      progress.resultsKeptOrNot(),
    ]);
    games = updated(games, entries);
    if (readable) readable = updated(readable, entries);
    suitable = suitableFor(results, games);
  }

  /**
   * Finds the game that the player has not finished yet, and who suits them in another one. As long
   * as a game goes on, neither is needed. There may be many megabytes of games, so the app does not
   * look through all of them more often than it has to.
   */
  function look(): Promise<unknown> {
    if (view && !view.isWaiting && !view.game.isOver) looking = table.look();
    else {
      const list = progress.games.list();
      looking = Promise.all([table.look(list), assessPlayer(list)]);
    }
    return answerOr(looking, undefined);
  }

  /**
   * This has to come first, whenever somebody opens the page. A game that is over stays there, but
   * only until they have practised since. A round of nothing but blunders leaves no results.
   */
  export function open(): Promise<unknown> {
    if (!view?.game.isOver) return look();
    const practised = Promise.all([progress.resultsKeptOrNot(), progress.games.attempts()]);
    const making = practised.then((done) => table.makeRoom(done.flat()));
    return answerOr(making.then(look), undefined);
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import Board from '../board/Board.svelte';
  import { Line } from '../board/line';
  import PageName from '../frame/PageName.svelte';
  import deAftermath from '../i18n/de/aftermath';
  import de from '../i18n/de/game';
  import deHalt from '../i18n/de/halt';
  import deWhy from '../i18n/de/why';
  import enAftermath from '../i18n/en/aftermath';
  import en from '../i18n/en/game';
  import enHalt from '../i18n/en/halt';
  import enWhy from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { beginClicks, beginPage } from '../page';
  import BoardAndText from '../parts/BoardAndText.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import { InSight } from '../parts/in-sight';
  import MainButton from '../parts/MainButton.svelte';
  import { newId } from '../progress/id';
  import BeforeGame from './BeforeGame.svelte';
  import { beginGame } from './begin';
  import Halt from './Halt.svelte';
  import { describeHalt, whyHalt } from './halt-wording';
  import Steady from './Steady.svelte';
  import UnlessAsked from './UnlessAsked.svelte';
  import { describeGame, describeWaiting, nameGame } from './wording';

  const t = $derived(texts({ de, en }));
  const haltTexts = $derived(
    texts({
      de: { halt: deHalt, aftermath: deAftermath, why: deWhy },
      en: { halt: enHalt, aftermath: enAftermath, why: enWhy },
    }),
  );

  /** Whom the player prefers in the next game to the opponent that the app suggests. */
  let preferred = $state<number>();
  let isThere = true;
  let isBeginning = false;

  const opponent = $derived(preferred ?? suitable.opponent);

  const game = $derived(view?.game);
  const halt = $derived(view?.halt);
  const line = $derived(halt?.line ?? game?.line ?? Line.fromStart());
  const orientation = $derived(game?.beginning.player ?? (colour === 'black' ? 'black' : 'white'));
  const words = $derived.by(() => {
    if (!view) return '';
    if (view.isWaiting) return isAsking ? t.sureNew : describeWaiting(view.game, t);
    if (isAsking) return t.sure;
    if (halt) return describeHalt(halt, haltTexts);
    return view.isStuck ? t.noEngine : describeGame(view.game, t);
  });

  /** What a halt says is one line about its cost, once that is known, and one about the board. */
  const [headline, ...more] = $derived(words.split('\n'));

  /** Whatever the second of the first two buttons may say */
  const seconds = $derived([t.resign, t.goOn, t.review]);

  const reason = $derived(halt && whyHalt(halt, haltTexts));
  let reasonBox = $state<HTMLElement>();
  const inSight = new InSight();

  $effect(() => {
    // With another message above it, the reason may be further down.
    void words;
    if (reasonBox) inSight.follow(reasonBox, !!reason);
  });

  // As much as fits into the rows below, see there. A game that never stops has fewer of them.
  const below = $derived(
    view?.game.beginning.halts
      ? { wide: 7.375, narrow: 12.25, phone: 12.25 }
      : { wide: 5.25, narrow: 7.625, phone: 7.625 },
  );

  onMount(() => {
    table.sitDown();
    return () => {
      isThere = isAsking = false;
      table.leave();
    };
  });

  async function begin(halts: boolean) {
    // Another click may have begun it.
    if (isBeginning) return;
    isBeginning = true;
    const lot = newId();
    // Whoever else turns out to suit the player meanwhile, this is what they have seen.
    const choice = { opponent, colour, halts };
    // If the app could not read the games, it may be able to now. But if the storage hangs, what it
    // has found out about the player by now has to do.
    const lookedAgain = looking.then(() => (notRead ? look() : undefined));
    await answerOr(lookedAgain, undefined);
    isBeginning = false;
    // The player may have left, or there is a game that is not over yet.
    if (view || !isThere) return;
    table.begin(newId(), beginGame(choice, lot, suitable.strength));
    preferred = undefined;
    beginPage();
  }

  /** The player is done with this game. There may be another one that is not over yet. */
  function clear() {
    table.clear();
    void look();
  }

  /** The same for the game that waits. It may have stopped at a draw, and that counts from now on. */
  function abandon() {
    const { id } = view!;
    table.abandon();
    // To read all of the games again takes longer, and until then, this one would not be over.
    void countIn(id);
    void look();
  }

  /** Whoever chooses something else at a halt does not want to resign. */
  function onchoose(choice: HaltChoice) {
    isAsking = false;
    table[choice]();
    // The game goes on, and whoever has gone down to the button needs the board again.
    if (choice === 'playBest' || choice === 'stay') beginPage();
  }

  /** Asks whether the player is sure, or takes the question back. */
  function toggleQuestion() {
    isAsking = !isAsking;
    // The second click of a double click is not meant for the other button in the same place.
    beginClicks();
  }

  /** After this, something else is where the mouse is. */
  function change(what: () => void) {
    what();
    beginPage();
  }
</script>

<svelte:window onfocus={look} />

<!-- It stays here, whatever else the player looks at. So this is where the tab leads. -->
{#if game}
  <PageName
    name={nameGame(game, t)}
    back={{ address: '#games', name: t.yourGames }}
    isFirst
    isHidden
  />
{/if}
{#if !view}
  <BeforeGame
    suitable={suitable.opponent}
    bind:opponent={() => opponent, (chosen) => (preferred = chosen)}
    bind:colour
    games={readable}
    {notRead}
    {notKept}
    onbegin={begin}
  />
{:else}
  <div class="look">
    <BoardAndText {below}>
      {#snippet board()}
        <Board
          position={line.position}
          lastMove={line.lastMove}
          {orientation}
          canMove={!view?.isWaiting && (halt ? halt.canMove : game?.turn === 'player')}
          marks={halt?.marks}
          onmove={(move) => {
            isAsking = false;
            table.play(move);
          }}
        />
      {/snippet}
      {#snippet text()}
        {#if view}
          <div class="around">
            <div class={{ rows: true, halts: view.game.beginning.halts }}>
              <div class={{ message: true, tight: notKept }}>
                <p role="status">
                  <b>{headline}</b>{#if more.length}{`\n${more.join('\n')}`}{/if}
                </p>
                {#if notKept}<p role="alert">{t.notKept}</p>{/if}
              </div>
              <!-- Its place is there from the start, so nothing moves at a halt. -->
              {#if view.game.beginning.halts}
                <p class="why" aria-live="polite" bind:this={reasonBox}>{reason}</p>
              {/if}
              <!-- They keep their places, and what cannot be undone is never where the mouse already
                   is. -->
              <div class={{ tools: true, waiting: view.isWaiting }}>
                {#if view.isWaiting}
                  {#if isAsking}
                    <GreyButton onclick={() => change(abandon)}>
                      <Steady text={t.abandon} others={[t.goOnWithGame]} />
                    </GreyButton>
                  {:else}
                    <MainButton onclick={() => change(() => table.goOn())}>
                      <Steady text={t.goOnWithGame} others={[t.abandon]} />
                    </MainButton>
                  {/if}
                  <GreyButton onclick={toggleQuestion}>
                    <Steady text={isAsking ? t.keep : t.newGame} others={[t.keep, t.newGame]} />
                  </GreyButton>
                {:else}
                  <!-- Two buttons, not one with two names: whoever presses Enter twice on the first one
                       would take back that they have resigned. -->
                  {#if isAsking}
                    <GreyButton onclick={() => change(() => table.resign())}>
                      <Steady text={t.yes} others={[t.takeBack]} />
                    </GreyButton>
                  {:else}
                    <GreyButton
                      command="takeBack"
                      disabled={!view.canTakeBack}
                      onclick={() => table.takeBack()}
                    >
                      <Steady text={t.takeBack} others={[t.yes]} />
                    </GreyButton>
                  {/if}
                  {#if view.game.isOver}
                    <GreyButton href="#games/{view.id}">
                      <Steady text={t.review} others={seconds} />
                    </GreyButton>
                  {:else}
                    <!-- A draw on the board may have ended the game, but it can still go on. -->
                    <GreyButton
                      command={isAsking ? undefined : 'resign'}
                      disabled={!!view.game.end}
                      onclick={toggleQuestion}
                    >
                      <Steady text={isAsking ? t.goOn : t.resign} others={seconds} />
                    </GreyButton>
                  {/if}
                {/if}
              </div>
              <div class="ways">
                {#if halt}
                  <Halt {halt} {isAsking} {onchoose} />
                {:else if view.game.isOver}
                  <MainButton onclick={() => change(clear)}>{t.again}</MainButton>
                {:else if view.isStuck}
                  <UnlessAsked {isAsking} onclick={() => table.retry()}>{t.retry}</UnlessAsked>
                {/if}
              </div>
            </div>
          </div>
        {/if}
      {/snippet}
    </BoardAndText>
  </div>
{/if}

<style>
  /* With a mouse, small letters leave more room to the board, also in a narrow window. */
  @media not (pointer: coarse) {
    .look {
      font-size: 0.8125rem;
    }
  }

  .around {
    container-type: inline-size;
  }

  /* On a phone and beside the board. The numbers add up to what is reserved above: 4 + 40 + 2 + two
     lines + 4 + 30 + 4 + 2 x 30 + 4 pixels, and a little more for a finger. */
  .rows {
    display: grid;
    grid-template:
      'message' minmax(2.5rem, auto)
      'why' auto
      'tools' auto
      'ways' auto / minmax(0, 1fr);
    row-gap: 0.25rem;
    align-items: center;
    padding-top: 0.25rem;
    line-height: 1.3;
  }

  .message {
    grid-area: message;
    min-width: 0;
  }

  p {
    margin: 0;
  }

  [role='status'] {
    font-size: 0.9375rem;
    white-space: pre-line;
  }

  b {
    font-weight: 600;
  }

  [role='alert'] {
    color: var(--wrong);
  }

  /* So that the warning has room below two lines of text */
  .tight p {
    font-size: 0.75rem;
    line-height: 0.875rem;
  }

  /* Two lines high, even while it is empty */
  .why {
    grid-area: why;
    align-self: start;
    min-height: 2lh;
    margin-top: -0.125rem;
    /* When the page goes to it, a little room is left to the tabs below. */
    scroll-margin-bottom: 0.5rem;
    color: var(--quiet);
  }

  .tools,
  .ways {
    display: flex;
    flex-wrap: wrap;
    align-content: start;
    gap: 0.25rem;
    --side: 0.5rem;
  }

  .tools {
    grid-area: tools;
  }

  /* As in `MainButton.svelte`, so that the question does not move them */
  .waiting {
    --side: min(1rem, 5vw);
    font-weight: 500;
  }

  .ways {
    --row: 1.875rem;
    grid-area: ways;
    min-height: var(--row);
  }

  .halts .ways {
    min-height: calc(2 * var(--row) + 0.25rem);
  }

  @media (pointer: coarse) {
    .ways {
      --row: 2.75rem;
    }
  }

  /* Below a board that is wide enough, the first buttons stand beside the message, and all of the
     others in one line. */
  @container (width >= 32rem) {
    .rows {
      grid-template:
        'message tools' minmax(2.5rem, auto)
        'why why' auto
        'ways ways' auto / minmax(0, 1fr) auto;
      column-gap: 0.75rem;
    }

    .halts .ways {
      min-height: var(--row);
    }

    .rows:not(.halts) .ways {
      justify-content: flex-end;
    }
  }
</style>
