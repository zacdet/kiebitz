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
  import Layout from '../game/Layout.svelte';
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
    step = Halting.at(blunder);
    reviewing.explain(blunder);
  }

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

  let head: HTMLElement;

  /** The list around this scrolls as little as it takes to have all of it in sight. The page stays. */
  function keepInSight(item: HTMLElement) {
    const list = item.offsetParent!;
    // Where there is room enough, the curve stays at the top of the list and covers what is there.
    const covered = getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
    const top = item.offsetTop - covered;
    const bottom = item.offsetTop + item.offsetHeight - list.clientHeight;
    if (list.scrollTop < bottom) list.scrollTop = bottom;
    if (list.scrollTop > top) list.scrollTop = top;
  }

  /** Whoever goes through the game with the moves in sight always sees the one on the board. */
  function follow(moves: HTMLElement) {
    void line;
    const { clientHeight, scrollTop } = moves.offsetParent!;
    if (chosen || moves.offsetTop > scrollTop + clientHeight) return;
    const move = moves.querySelector<HTMLElement>('[aria-current]');
    if (move) keepInSight(move);
  }
</script>

<Layout>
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
  {#snippet rest()}
    <div class={{ message: true, tight: notKept || scene.hasFailed }}>
      <p role="status">
        {halting ? describeHalt(halting, haltTexts) : describeGame(game, gameTexts)}
      </p>
      {#if scene.hasFailed}<p role="alert">{gameTexts.noEngine}</p>{/if}
      {#if notKept}<p role="alert">{gameTexts.notKept}</p>{/if}
    </div>
    <div class="buttons">
      <Controls bind:line={() => line, goTo} bind:orientation />
      <a href={analysisOf(place)} onclick={leave}>{gameTexts.analyse}</a>
    </div>
    <div class="list">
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
          <!-- It does not show. But whoever cannot use a mouse goes through the game with it, and a
               screen reader says where the board is. -->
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
      <Numbers beginning={game.beginning} {scene} percent={words.percent} />
      <h2 id="blunders">{t.yourBlunders}</h2>
      <p class="quiet">{t.yardsticks}</p>
      {#if scene.blunders.length}
        <ol class="blunders" aria-labelledby="blunders">
          {#each scene.blunders as blunder (blunder.id)}
            {const move = $derived(nameOf(blunder.line))}
            {const cost = $derived(haltTexts.aftermath[blunder.cost])}
            {const isChosen = $derived(blunder.id === chosen)}
            <li {@attach isChosen && keepInSight}>
              <button
                aria-label={inWords(move, cost, blunder.isTakenBack && t.takenBack)}
                aria-pressed={isChosen}
                onclick={(event) => toggle(blunder, event)}
              >
                <span>{move.number} <Notation san={move.san} /></span>
                <span>{cost}</span>
                {#if blunder.isTakenBack}<span class="quiet">{t.takenBack}</span>{/if}
              </button>
              {#if isChosen}
                <p aria-live="polite">{halting && whyHalt(halting, haltTexts)}</p>
              {/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p>{scene.isComplete ? t.none : t.noneSoFar}</p>
      {/if}
      <h2>{analysisTexts.moves}</h2>
      {#if opening}<p>{openings?.translate(opening.name, language.current)}</p>{/if}
      <div {@attach follow}>
        <MoveList {line} onchoose={(ply) => goTo(line.at(ply))} {remark} />
      </div>
    </div>
  {/snippet}
</Layout>

<style>
  p {
    margin: 0;
  }

  /* So high that nothing below it moves when it says what a blunder costs, or that something does not
     work. */
  .message {
    align-content: center;
    min-height: 3rem;
    white-space: pre-line;
  }

  .tight {
    font-size: 0.875rem;
    line-height: 1rem;
  }

  [role='alert'] {
    color: var(--wrong);
  }

  /* The curve reaches from one edge to the other, and at its ends the dots stick out. */
  .head {
    padding: 0.5rem 0.5rem 0.25rem;
    margin: 0 -0.5rem;
    background: var(--ground);
  }

  /* In a low window, it makes room for the rest as soon as somebody scrolls. */
  @container (height >= 16rem) {
    .head {
      position: sticky;
      top: 0;
      /* Above the pieces in the list, which Chessground puts on a layer of their own */
      z-index: 3;
    }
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
    gap: 0 1rem;
  }

  .quiet {
    color: var(--quiet);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
  }

  a {
    margin-left: auto;
    line-height: 2.75rem;
    color: var(--quiet);
  }

  /* It scrolls on its own and never makes the page higher. */
  .list {
    position: relative;
    flex: 1;
    min-height: 7rem;
    padding: 0 0.5rem;
    margin: -0.5rem -0.5rem 0;
    overflow-y: auto;
    container-type: size;
    font-size: 0.875rem;
  }

  h2 {
    margin: 1rem 0 0.25rem;
    font-size: 1rem;
  }

  .blunders {
    padding: 0;
    margin: 0.5rem 0 0;
    list-style: none;
  }

  li + li {
    margin-top: 0.25rem;
  }

  li button {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.75rem;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.25rem 0.5rem;
    text-align: left;
    color: var(--ink);
    background: var(--press);
  }

  /* In the colour in which the board shows the last move, also under the mouse */
  .blunders [aria-pressed='true'] {
    background: var(--range);
  }

  /* Two lines high, even before it says anything */
  li p {
    min-height: 2lh;
    padding: 0.25rem 0.5rem 0;
  }

  @media (forced-colors: active) {
    li button {
      border: 1px solid;
    }

    .blunders [aria-pressed='true'] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
