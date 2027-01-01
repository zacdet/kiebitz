<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { bring } from '../analysis/brought';
  import MoveList from '../analysis/MoveList.svelte';
  import Notation from '../analysis/Notation.svelte';
  import { oneByOne, spoken, writeDown, type Move } from '../analysis/notation';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import { once, type Line } from '../board/line';
  import { engine } from '../engine';
  import type { Game } from '../game/game';
  import { describeHalt, whyHalt } from '../game/halt-wording';
  import { Halting } from '../game/halting';
  import { analysisOf, reviewOf } from '../game/place';
  import { describeGame } from '../game/wording';
  import deAftermath from '../i18n/de/aftermath';
  import deAnalysis from '../i18n/de/analysis';
  import deGame from '../i18n/de/game';
  import deHalt from '../i18n/de/halt';
  import de from '../i18n/de/review';
  import deWhy from '../i18n/de/why';
  import enAftermath from '../i18n/en/aftermath';
  import enAnalysis from '../i18n/en/analysis';
  import enGame from '../i18n/en/game';
  import enHalt from '../i18n/en/halt';
  import en from '../i18n/en/review';
  import enWhy from '../i18n/en/why';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import BoardAndList from '../parts/BoardAndList.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import { narrow } from '../parts/narrow';
  import { progress } from '../progress';
  import Curve from './Curve.svelte';
  import { plyAt } from './curve';
  import Numbers from './Numbers.svelte';
  import { Reviewing, type OwnBlunder, type Scene } from './reviewing';
  import { asPercent, describeChance, describeCurve, describePosition, signs } from './wording';

  interface Props {
    id: string;
    /** After so many half-moves of the game, it begins. */
    ply: number;
    /** A game that is over. */
    game: Game;
    /** The names of openings, unless they could not be loaded. */
    openings?: Openings;
  }

  let { id, ply, game, openings }: Props = $props();

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));
  const analysisTexts = $derived(texts({ de: deAnalysis, en: enAnalysis }));
  const names = $derived(texts({ de: deWhy, en: enWhy }));
  const words = $derived({ t, names, percent: asPercent(language.current) });
  /** Nobody can move here. So the board shows the better move by itself, and that stays. */
  const haltTexts = $derived({
    halt: { ...texts({ de: deHalt, en: enHalt }), solution: t.better, yourTurn: t.better },
    aftermath: texts({ de: deAftermath, en: enAftermath }),
    why: names,
  });

  const side = untrack(() => game.beginning.player);
  const opening = untrack(() => openings?.of(game.line.steps()));

  let scene = $state.raw<Scene>()!;
  let notKept = $state(progress.games.notKept);

  const reviewing = untrack(
    () =>
      new Reviewing(
        game,
        engine,
        (latest) => (scene = latest),
        (entries) =>
          void progress.games.record(id, entries).then(() => (notKept = progress.games.notKept)),
      ),
  );
  reviewing.start();
  onDestroy(() => reviewing.leave());

  /** The game with the position on the board, or to which the board goes back after a blunder. */
  let line = $state.raw(untrack(() => game.line.at(ply)));
  let orientation = $state(side);
  /** After how many half-moves the position is that the mouse points to. */
  let pointed = $state<number>();

  /** The blunder that the board plays through, and how far it has got. */
  let chosen = $state<string>();
  let step = $state.raw<Halting>();
  const halting = $derived.by(() => {
    const why = scene.blunders.find((one) => one.id === chosen)?.why;
    // Without an engine, nobody is ever going to know.
    return step && (why || scene.hasFailed) ? step.decide(why ?? {}) : step;
  });
  const shown = $derived(halting?.line ?? line);
  const pause = $derived(halting?.pause);
  /** Whether there is something new to read next to the reply. Then the pause begins anew. */
  const isToRead = $derived(!!halting?.hasJustReplied && halting.isDecided);

  $effect(() => {
    const now = step;
    void isToRead;
    if (!now || pause === undefined) return;
    const timer = setTimeout(() => {
      const next = now.proceed();
      step = next.shows === 'nothing' && next.choices.solution ? next.reveal() : next;
    }, pause);
    return () => clearTimeout(timer);
  });

  function goTo(to: Line) {
    line = to;
    chosen = step = pointed = undefined;
  }

  /** The board plays through a blunder, or it goes back to the game. */
  function toggle(blunder: OwnBlunder, { detail }: MouseEvent) {
    // The second click of a double click is not meant to end what the first one has begun.
    if (detail > 1) return;
    const isNew = blunder.id !== chosen;
    goTo(blunder.at);
    if (!isNew) return;
    chosen = blunder.id;
    blunderWasInSight = true;
    step = Halting.at(blunder);
    reviewing.explain(blunder);
  }

  /** What a halt says is one line about its cost, once that is known, and one about the board. */
  const [headline, ...more] = $derived(
    (halting ? describeHalt(halting, haltTexts) : describeGame(game, gameTexts)).split('\n'),
  );

  const place = $derived({ id, ply: line.ply });

  /** The player goes on to the analysis board. */
  function leave() {
    // Whoever comes back with the button of the browser finds the game where they have left it.
    history.replaceState(null, '', reviewOf(place));
    bring(analysisOf(place), shown);
  }

  const last = $derived(line.last().ply);
  const moves = $derived(oneByOne(writeDown(line)));
  /** What stands below the curve is about this one. */
  const shownPly = $derived(pointed ?? line.ply);
  const shownMove = $derived(moves[shownPly - 1]);

  /** For screen readers, which know nothing about the pieces in front of the moves */
  const inWords = (move: Move, ...more: (string | false | undefined)[]) =>
    [`${move.number} ${spoken(move.san, analysisTexts, names)}`, ...more]
      .filter(Boolean)
      .join(', ');

  /** Which move has led to a position, and what there is to say about that. */
  function describe(ply: number): string {
    const move = moves[ply - 1];
    const slip = scene.review.slips[ply];
    const position = describePosition(scene.review, ply, side, words);
    return move ? inWords(move, slip && t[slip], position) : `${t.beginning}, ${position}`;
  }

  function remark(ply: number) {
    const slip = scene.review.slips[ply];
    return slip && { sign: signs[slip], words: t[slip] };
  }

  const plyUnder = ({ clientX, currentTarget }: MouseEvent) => {
    const { left, width } = (currentTarget as Element).getBoundingClientRect();
    return plyAt((clientX - left) / width, last);
  };

  /** The last move of a line. The player may have taken it back since, so it need not be in the list. */
  const nameOf = once((line) => oneByOne(writeDown(line.withoutRest())).at(-1)!);

  let head = $state<HTMLElement>();
  let moveBox = $state<HTMLElement>();
  /** How much room there is for all of this, and for the moves. It changes with the window. */
  let room = $state.raw<DOMRectReadOnly>();
  let roomForMoves = $state.raw<DOMRectReadOnly>();

  /** What is around this scrolls as little as it takes to have all of it in sight. The page stays. */
  function keepInSight(item: HTMLElement) {
    const around = item.offsetParent!;
    const { top, bottom } = edgesOf(item);
    if (around.scrollTop < bottom) around.scrollTop = bottom;
    if (around.scrollTop > top) around.scrollTop = top;
  }

  /** From the first of these places to the second one, all of it is in sight. */
  function edgesOf(item: HTMLElement) {
    const around = item.offsetParent!;
    // On a phone, the curve may stay at the top and cover what is there.
    const covers = head && around.contains(head) && getComputedStyle(head).position === 'sticky';
    return {
      top: item.offsetTop - (covers ? head!.offsetHeight : 0),
      bottom: item.offsetTop + item.offsetHeight - around.clientHeight,
    };
  }

  const reason = $derived(halting && whyHalt(halting, haltTexts));

  /**
   * In a window of another size, the blunder that somebody has chosen is somewhere else. And with large
   * letters, the reason may take more lines than there is room for before it comes. Whoever has scrolled
   * away meanwhile stays there.
   */
  function keepBlunderInSight(item: HTMLElement) {
    void [room, reason];
    blunder = item;
    if (!blunderWasInSight) return;
    keepInSight(item);
    // With very large letters, there is not enough room for all of it. Then the reason is what is new.
    const around = item.offsetParent!;
    const { top, bottom } = edgesOf(item);
    const said = item.querySelector<HTMLElement>('p');
    if (bottom > top && said) around.scrollTop = Math.min(bottom, edgesOf(said).top);
  }

  let blunder: HTMLElement | undefined;
  let blunderWasInSight = false;

  const moveOnBoard = (moves = moveBox) => moves?.querySelector<HTMLElement>('[aria-current]');

  /** What the list has last shown and how, and whether the player has had it in sight since. */
  let followed: { line: Line; chosen: string | undefined; areAlone: boolean } | undefined;
  let wasInSight = false;

  /** How much room there was when the list has last followed */
  let size = '';

  const sizeOf = (box: HTMLElement) =>
    [box, box.offsetParent!].map((one) => `${one.clientWidth} x ${one.clientHeight}`).join();

  function look() {
    // In a window of another size, the browser scrolls before this hears of it. Nobody has done that.
    if (!moveBox || sizeOf(moveBox) !== size) return;
    wasInSight = isInSight(moveOnBoard());
    blunderWasInSight = isInSight(blunder);
  }

  function isInSight(item: HTMLElement | null | undefined) {
    if (!item?.offsetParent) return false;
    const { top, bottom } = edgesOf(item);
    const { scrollTop } = item.offsetParent;
    // What is higher than the room for it can only fill that.
    return scrollTop >= Math.min(top, bottom) - 1 && scrollTop <= Math.max(top, bottom) + 1;
  }

  /**
   * Whoever goes through the game always sees the move on the board. Where the moves have no room of
   * their own, that only goes for whoever has them in sight. And in a window of another size, they stay
   * where they were.
   */
  function follow(moves: HTMLElement) {
    void [room, roomForMoves];
    const around = moves.offsetParent!;
    const areAlone = around === moves.parentElement;
    const isNew =
      line !== followed?.line || chosen !== followed.chosen || (areAlone && !followed.areAlone);
    followed = { line, chosen, areAlone };
    size = sizeOf(moves.parentElement!);
    // When all of this appears, `moveBox` is not there yet.
    const move = moveOnBoard(moves);
    if (!move && areAlone) around.scrollTop = 0;
    const areInSight = moves.offsetTop <= around.scrollTop + around.clientHeight;
    const isWanted = isNew ? areInSight : wasInSight;
    if (move && isWanted && (areAlone || !chosen)) keepInSight(move);
    wasInSight = isInSight(move);
  }
</script>

{#snippet chances()}
  <div class="head" bind:this={head}>
    <div class="curve">
      <Curve
        review={scene.review}
        {side}
        description={describeCurve(scene.review, side, words)}
        {names}
        at={line.ply}
        {pointed}
      />
      <!-- It does not show. But whoever cannot use a mouse goes through the game with it, and a screen
           reader says where the board is. -->
      <input
        type="range"
        min="0"
        max={last}
        value={line.ply}
        aria-label={t.chances}
        aria-valuetext={describe(line.ply)}
        oninput={({ currentTarget }) => goTo(line.at(currentTarget.valueAsNumber))}
        onclick={(event) => goTo(line.at(plyUnder(event)))}
        onpointermove={(event) => (pointed = plyUnder(event))}
        onpointerleave={() => (pointed = undefined)}
      />
    </div>
    <!-- A screen reader gets this from the curve. -->
    <p class="caption" aria-hidden="true">
      {#if shownMove}
        <span>
          {shownMove.number}
          <Notation san={shownMove.san} />{remark(shownPly)?.sign}
        </span>
      {:else}
        <span>{t.beginning}</span>
      {/if}
      <span class="quiet">{describeChance(scene.review.chances[shownPly], side, words)}</span>
    </p>
  </div>
{/snippet}

{#snippet analyse()}
  <GreyButton href={analysisOf(place)} onclick={leave}>{gameTexts.analyse}</GreyButton>
{/snippet}

<div class="look review">
  <BoardAndList>
    {#snippet board()}
      <Board
        position={shown.position}
        lastMove={shown.lastMove}
        {orientation}
        canMove={false}
        marks={halting?.marks}
        onmove={() => {}}
      />
    {/snippet}
    {#snippet tools()}
      <div class="tools">
        <div class={{ top: true, beside: !narrow.current }}>
          <div class={{ message: true, tight: notKept || scene.hasFailed }}>
            <p role="status">
              <b>{headline}</b>{#if more.length}<small>{`\n${more.join('\n')}`}</small>{/if}
            </p>
            <div class="warnings">
              {#if scene.hasFailed}<p role="alert">{gameTexts.noEngine}</p>{/if}
              {#if notKept}<p role="alert">{gameTexts.notKept}</p>{/if}
            </div>
          </div>
          <div class="buttons">
            <Controls bind:line={() => line, goTo} bind:orientation />
            <!-- The list has no room for it on a phone, and its end is far away. -->
            {#if narrow.current}{@render analyse()}{/if}
          </div>
        </div>
        {#if !narrow.current}{@render chances()}{/if}
      </div>
    {/snippet}
    {#snippet list()}
      <div class="side">
        <div class="parts" bind:contentRect={room} onscroll={look}>
          {#if narrow.current}{@render chances()}{/if}
          <div class="about" onscroll={look}>
            <div class="box numbers">
              <Numbers beginning={game.beginning} {scene} percent={words.percent} />
            </div>
            <h2 id="blunders">{t.yourBlunders}</h2>
            {#if scene.blunders.length}
              <ol class="box blunders" aria-labelledby="blunders">
                {#each scene.blunders as blunder (blunder.id)}
                  {const move = $derived(nameOf(blunder.line))}
                  {const cost = $derived(haltTexts.aftermath[blunder.cost])}
                  {const isChosen = $derived(blunder.id === chosen)}
                  <li {@attach isChosen && keepBlunderInSight}>
                    <button
                      aria-label={inWords(move, cost, blunder.isTakenBack && t.takenBack)}
                      aria-pressed={isChosen}
                      onclick={(event) => toggle(blunder, event)}
                    >
                      <span>{move.number} <Notation san={move.san} /></span>
                      <span class="cost">
                        {cost}
                        {#if blunder.isTakenBack}<small>{t.takenBack}</small>{/if}
                      </span>
                    </button>
                    {#if isChosen}
                      <p class="quiet" aria-live="polite">
                        {reason}
                      </p>
                    {/if}
                  </li>
                {/each}
              </ol>
            {:else}
              <p class="box none">{scene.isComplete ? t.none : t.noneSoFar}</p>
            {/if}
            <p class="note">{t.yardsticks}</p>
          </div>
          <div class="moves">
            <div class="title">
              <h2>{analysisTexts.moves}</h2>
              {#if opening}<p>{openings?.translate(opening.name, language.current)}</p>{/if}
            </div>
            <div class="box" bind:this={moveBox} bind:contentRect={roomForMoves} onscroll={look}>
              <div {@attach follow}>
                <MoveList {line} onchoose={(ply) => goTo(line.at(ply))} {remark} />
              </div>
            </div>
          </div>
        </div>
        {#if !narrow.current}<div class="end">{@render analyse()}</div>{/if}
      </div>
    {/snippet}
  </BoardAndList>
</div>

<style>
  /* With very large letters, the page scrolls after all. Chromium would take it back to its top as soon
     as the reason appears in the list. */
  :global(html:has(> body .review)) {
    overflow-anchor: none;
  }

  p {
    margin: 0;
  }

  .tools {
    --curve: 3.75rem;
    container-type: inline-size;
  }

  .top {
    display: grid;
    gap: 0.25rem 0.75rem;
  }

  /* So high that nothing below it moves when it says what a blunder costs, or that something does not
     work. */
  .message {
    align-content: center;
    min-width: 0;
    min-height: 2.75rem;
    line-height: 1.2;
  }

  [role='status'] {
    font-size: 0.9375rem;
    white-space: pre-line;
  }

  b {
    font-weight: 600;
  }

  [role='status'] small {
    font-size: 0.8125rem;
    color: var(--quiet);
  }

  .warnings {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.75rem;
  }

  [role='alert'] {
    color: var(--wrong);
  }

  .tight :is(p, small) {
    font-size: 0.75rem;
    line-height: 0.8125rem;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem;
    --side: 0.75rem;
  }

  /* There, both warnings take a line each. */
  @container (width < 20rem) {
    .message {
      min-height: 3.5rem;
    }

    .head {
      --curve: 3.25rem;
    }

    .caption {
      font-size: var(--small);
    }
  }

  /* Here, the steps have room beside the message, but with a finger the longest one takes three lines. */
  @container (width >= 25rem) {
    .beside {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
    }

    .beside .message {
      min-height: 3.5rem;
    }

    .head {
      --curve: clamp(6rem, 14.5dvh, 8rem);
    }
  }

  .head {
    padding-top: 0.375rem;
  }

  .curve {
    position: relative;
  }

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    appearance: none;
    background: none;
    cursor: pointer;
  }

  /* Without any width, the browser takes the same place for a move as the curve. */
  input::-webkit-slider-thumb {
    width: 1px;
    height: 100%;
    appearance: none;
  }

  input::-moz-range-thumb {
    width: 1px;
    height: 100%;
    border: 0;
    background: none;
  }

  .caption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 0.5rem;
  }

  .quiet {
    color: var(--quiet);
  }

  .side {
    display: flex;
    flex-direction: column;
    height: 100%;
    container-type: size;
  }

  /* It scrolls on its own and never makes the page higher. */
  .parts {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  /* The curve reaches from one edge to the other, and at its ends the dots stick out. */
  .parts > .head {
    --curve: 3rem;
    padding: 0.5rem 0.5rem 0.25rem;
    background: var(--ground);
  }

  /* In a low window, it makes room for the rest as soon as somebody scrolls. */
  @container (height >= 16rem) {
    .parts > .head {
      position: sticky;
      top: 0;
      /* Above the pieces in the list, which Chessground puts on a layer of their own */
      z-index: 3;
    }
  }

  .box {
    margin: 0;
    border-radius: 0.75rem;
    background: var(--box);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .numbers {
    padding: 0.375rem 0.875rem 0.5rem;
  }

  h2 {
    margin: 0.875rem 0.875rem 0.375rem;
    font-size: inherit;
    font-weight: 600;
  }

  .none {
    padding: 0.5rem 0.875rem;
  }

  .note {
    margin: 0.375rem 0.875rem 0;
    font-size: var(--small);
    line-height: 1.3;
    color: var(--quiet);
  }

  .blunders {
    padding: 0;
    list-style: none;
  }

  /* The line between two rows ends where their text does. */
  li:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  li button {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 0.75rem;
    width: 100%;
    min-height: 2.25rem;
    padding: 0.375rem 0.875rem;
    border-radius: 0;
    line-height: 1.3;
    text-align: left;
    color: inherit;
  }

  li:first-child button {
    border-radius: 0.75rem 0.75rem 0 0;
  }

  li:last-child button:last-child {
    border-bottom-right-radius: 0.75rem;
    border-bottom-left-radius: 0.75rem;
  }

  .cost {
    margin-left: auto;
    text-align: right;
    color: var(--quiet);
  }

  .cost small {
    display: block;
    font-size: var(--small);
  }

  li button:hover:enabled {
    --quiet: var(--quiet-under-mouse);
    background: var(--press);
  }

  li button:active:enabled,
  li [aria-pressed='true'],
  li [aria-pressed='true']:hover:enabled {
    --quiet: var(--ink);
    background: var(--down);
  }

  /* Two lines high, even before it says anything, and more where the longest reason needs them */
  li p {
    min-height: 2lh;
    padding: 0.25rem 0.875rem 0.5rem;
    line-height: 1.3;
  }

  @container (width < 21rem) {
    li p {
      min-height: 3lh;
    }
  }

  @container (width < 15rem) {
    li p {
      min-height: 4lh;
    }
  }

  /* The name of the opening stands beside that of the list, or below if it is longer. */
  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.5rem;
    margin: 0.875rem 0.875rem 0.375rem;
    line-height: 1.3;
  }

  .title h2 {
    margin: 0;
  }

  .title p {
    font-size: var(--small);
    color: var(--quiet);
  }

  .moves .box {
    padding: 0.25rem 0.5rem;
  }

  .end {
    flex: none;
    padding-top: 0.5rem;
    text-align: right;
  }

  /* With enough room, the moves scroll on their own. So whoever reads about a blunder sees its move
     there as well. */
  @container (height >= 22rem) {
    .parts {
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .about {
      position: relative;
      flex: 0 1 auto;
      min-height: 0;
      overflow-y: auto;
    }

    .moves {
      display: flex;
      flex: 1 1 9rem;
      flex-direction: column;
      min-height: max(9rem, 30cqh);
    }

    .moves .box {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }
  }

  @media (pointer: coarse) {
    li button {
      min-height: 2.75rem;
    }
  }

  @media (forced-colors: active) {
    .box {
      outline: 1px solid;
      outline-offset: -1px;
    }

    li:not(:first-child) {
      border-top: 1px solid;
    }

    li [aria-pressed='true'],
    li [aria-pressed='true']:hover:enabled {
      --quiet: Canvas;
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
