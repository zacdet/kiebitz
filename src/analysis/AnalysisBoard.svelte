<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { makeSan } from 'chessops/san';
  import type { Color } from 'chessops/types';
  import { untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import { Line } from '../board/line';
  import type { Mark } from '../board/marks';
  import { engine } from '../engine';
  import type { Finding } from '../engine/engine';
  import deAftermath from '../i18n/de/aftermath';
  import de from '../i18n/de/analysis';
  import deBoard from '../i18n/de/board';
  import deNames from '../i18n/de/why';
  import enAftermath from '../i18n/en/aftermath';
  import en from '../i18n/en/analysis';
  import enBoard from '../i18n/en/board';
  import enNames from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { positionAt } from './address';
  import { Analyst, MOVES, type Analysis } from './analyst';
  import Notation from './Notation.svelte';
  import { spoken, writeDown } from './notation';
  import { Study } from './study';
  import { asNumber, ending, whiteChances, whoIsBetter } from './wording';

  interface Props {
    /** The position to begin with, as in its address. It never changes. */
    part?: string;
  }

  let { part }: Props = $props();

  /** How long the board waits before the next move that it plays by itself, in milliseconds. */
  const PAUSE = 1200;

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const names = $derived(texts({ de: deNames, en: enNames }));
  const aftermathTexts = $derived(texts({ de: deAftermath, en: enAftermath }));

  const begin = () => Study.of(Line.from(positionAt(part)));

  let study = $state.raw(untrack(begin));
  let orientation = $state<Color>('white');

  /** The position that it is about, also while the board shows how it can go on. */
  const position = $derived(study.line.position);

  const analyst = new Analyst(engine);
  /** The latest that is known, and about which position. */
  let latest = $state.raw<Analysis & { position: Chess }>();
  /** What is known about this one. While the board plays through a move, nothing about it changes. */
  const analysis = $derived(study.analysis ?? (latest?.position === position ? latest : undefined));

  $effect(() => {
    const asked = position;
    if (asked.isEnd()) return;
    const goesOn = new AbortController();
    void analyst.analyse(asked, goesOn.signal, (known) => {
      latest = { ...known, position: asked };
    });
    return () => goesOn.abort();
  });

  const over = $derived(ending(position));

  /**
   * The words and the bar are about this: the move that the board plays through, or the best one.
   * Until something is known about a position, what is known about the one before stays.
   */
  const judged = $derived(study.finding ?? latest?.moves[0]);
  const hasFailed = $derived(!!latest?.isFinal && !judged);
  const words = $derived.by(() => {
    if (!study.isReliable) return aftermathTexts.continuation;
    if (over) return over === 'tooFewPieces' ? t.tooFewPieces : boardTexts[over];
    if (hasFailed) return t.noEngine;
    if (judged) return whoIsBetter(judged.score, latest!.position.turn, t);
    return position.turn === 'white' ? boardTexts.whiteToMove : boardTexts.blackToMove;
  });
  const white = $derived(
    over || !latest ? whiteChances(position) : whiteChances(latest.position, judged?.score),
  );

  const marks = $derived.by((): Mark[] => {
    const best = study.finding ? undefined : analysis?.moves[0]?.moves[0];
    return best ? [{ kind: 'arrow', from: best.from, to: best.to }] : [];
  });

  /** The board begins to play through this move, or it goes back. */
  function toggle(finding: Finding, { detail }: MouseEvent) {
    // The second click of a double click is not meant to end what the first one has begun.
    if (detail > 1) return;
    study = finding === study.finding ? study.stop() : study.show(finding, analysis!);
  }

  // Another of the best moves begins with a pause of its own.
  const playing = $derived(study.isPlaying ? study.finding : undefined);

  $effect(() => {
    if (!playing) return;
    const timer = setInterval(() => (study = study.proceed()), PAUSE);
    return () => clearInterval(timer);
  });

  const written = $derived(writeDown(study.line));

  /**
   * Keeps the last of these moves that is on the board in sight. Only the list scrolls for that, not
   * the page, and it stays where somebody has scrolled it while the board plays by itself.
   */
  function follow(list: HTMLElement) {
    void position;
    const move = list.querySelector<HTMLElement>('[aria-current]');
    list.scrollTop = move ? move.offsetTop - (list.clientHeight - move.offsetHeight) / 2 : 0;
  }

  function startOver() {
    // Behind another address there is a page of its own. The way back leads to this position then.
    if (part) location.hash = '#analysis';
    else study = begin();
  }
</script>

<div class="layout">
  <div class="board">
    <!-- What plays by itself waits for whoever takes hold of a piece, or draws. -->
    <Board
      position={study.shown.position}
      lastMove={study.shown.lastMove}
      {orientation}
      {marks}
      onmove={(move) => (study = study.play(move))}
      ontouch={() => (study = study.pause())}
    />
    <!-- The words say the same. -->
    <div class={{ bar: true, turned: orientation === 'black' }} aria-hidden="true">
      <div style:height="{white}%"></div>
    </div>
  </div>
  <div class="rest">
    <p role="status" aria-busy={!over && !analysis?.isFinal}>{words}</p>
    <!-- When the game is over, there are none, and nothing takes their place. -->
    <div class={{ none: over || hasFailed }}>
      <h2 id="best">{position.turn === 'white' ? t.bestForWhite : t.bestForBlack}</h2>
      <!-- There is always room for all of them. -->
      <ol class="best" aria-labelledby="best">
        {#each { length: MOVES }, i}
          {const finding = $derived(analysis?.moves[i])}
          <li>
            {#if finding}
              {const san = $derived(makeSan(position, finding.moves[0]!))}
              <button
                aria-label="{spoken(san, t, names)}: {whoIsBetter(finding.score, position.turn, t)}"
                aria-pressed={finding === study.finding}
                onclick={(event) => toggle(finding, event)}
              >
                <Notation {san} />
                <span>{asNumber(finding.score, position.turn, t)}</span>
              </button>
            {/if}
          </li>
        {/each}
      </ol>
    </div>
    <div class="moves" {@attach follow}>
      {#if written.length}
        <ol aria-label={t.moves}>
          {#each written as { number, moves } (number)}
            <li>
              {number}
              {#each moves as { ply, san } (ply)}
                <button
                  aria-label={spoken(san, t, names)}
                  aria-current={ply === study.line.ply || undefined}
                  onclick={() => (study = study.goTo(ply))}
                >
                  <Notation {san} />
                </button>
              {/each}
            </li>
          {/each}
        </ol>
      {:else}
        {t.noMoves}
      {/if}
    </div>
    <Controls
      bind:line={() => study.shown, (shown) => (study = study.browse(shown))}
      bind:orientation
    >
      <button class="over" aria-label={t.startOver} title={t.startOver} onclick={startOver}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 5v5h5M5.5 10a7.5 7.5 0 1 1-.6 5" />
        </svg>
      </button>
    </Controls>
  </div>
</div>

<style>
  /* Where these parts go and how much room they get depends on the window. AnalysisPage.svelte sees
     to that. */
  .layout {
    display: grid;
    grid-template: var(--places);
    min-height: var(--height);
  }

  /* No wider than what is in it, so that the bar stands next to the board. */
  .board {
    grid-area: board;
    align-self: start;
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: calc(var(--board) + var(--bar));
    padding-right: var(--bar);
    margin: 0 auto;
  }

  .bar {
    position: absolute;
    inset: 0 0 0 auto;
    display: flex;
    flex-direction: column-reverse;
    width: calc(var(--bar) - 0.25rem);
    background: #3b3b3c;
    /* On a light ground, the white part would have no edge. */
    outline: 1px solid var(--pale);
    outline-offset: -1px;
    forced-color-adjust: none;
  }

  .bar div {
    background: #fafafa;
  }

  .turned {
    flex-direction: column;
  }

  .rest {
    grid-area: rest;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: var(--apart);
  }

  p {
    margin: 0;
  }

  /* With large letters, some of the sentences take two lines, and with even larger ones, so does one
     of the headings. What stands below them never moves. */
  @container (width < 18rem) {
    p {
      min-height: 2lh;
    }
  }

  @container (width < 12rem) {
    h2 {
      min-height: 2lh;
    }
  }

  /* It may still change its mind. */
  [aria-busy='true'] {
    color: var(--quiet);
  }

  /* Nearer to the moves than to the words, without taking any more room */
  h2 {
    margin: -0.25rem 0 0.25rem;
    font-size: 0.875rem;
    font-weight: 400;
    line-height: 1.25;
    color: var(--quiet);
  }

  .none {
    visibility: hidden;
  }

  ol {
    padding: 0;
    margin: 0;
    list-style: none;
  }

  .best {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--move)), 1fr));
    gap: 0.25rem;
  }

  .best li {
    min-height: 2.75rem;
    container-type: inline-size;
  }

  .best button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    color: var(--ink);
    background: var(--press);
  }

  @container (width < 9rem) {
    .best button {
      flex-direction: column;
      justify-content: center;
      line-height: 1.2;
    }
  }

  /* It scrolls on its own and never makes the page higher. */
  .moves {
    position: relative;
    flex: 1;
    min-height: 3.5rem;
    overflow-y: auto;
    contain: size;
    color: var(--quiet);
  }

  .moves li {
    display: inline-block;
    margin-right: 0.5rem;
    white-space: nowrap;
  }

  .moves button {
    min-height: 1.75rem;
    padding: 0 0.25rem;
    color: var(--ink);
  }

  /* In the colour in which the board shows the last move */
  .best [aria-pressed='true'],
  .moves [aria-current] {
    background: var(--range);
  }

  /* Where a system replaces the colours, there are no such grounds. Its own colour for whatever is
     chosen may be hard to tell from the ground, but the two colours of its texts never are. */
  @media (forced-colors: active) {
    .best button {
      border: 1px solid;
    }

    .best [aria-pressed='true'],
    .moves [aria-current] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      /* Not at the edge, where it would look like a part of the page. */
      outline-offset: -4px;
      /* Otherwise the browser puts a ground of its own behind the letters. */
      forced-color-adjust: none;
    }
  }

  /* Out of the way of the others, because it cannot be undone */
  .over {
    margin-left: auto;
  }
</style>
