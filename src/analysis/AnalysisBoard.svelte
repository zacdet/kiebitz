<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { makeSan } from 'chessops/san';
  import type { Color } from 'chessops/types';
  import { tick, untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import IconButton from '../board/IconButton.svelte';
  import { Line } from '../board/line';
  import type { Mark } from '../board/marks';
  import { engine } from '../engine';
  import type { Finding } from '../engine/engine';
  import type { Game } from '../game/game';
  import deAftermath from '../i18n/de/aftermath';
  import de from '../i18n/de/analysis';
  import deBoard from '../i18n/de/board';
  import deFrame from '../i18n/de/frame';
  import dePicture from '../i18n/de/picture';
  import deSetUp from '../i18n/de/setup';
  import deNames from '../i18n/de/why';
  import enAftermath from '../i18n/en/aftermath';
  import en from '../i18n/en/analysis';
  import enBoard from '../i18n/en/board';
  import enFrame from '../i18n/en/frame';
  import enPicture from '../i18n/en/picture';
  import enSetUp from '../i18n/en/setup';
  import enNames from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { beginClicks, beginPage } from '../page';
  import { addressOf, positionAt } from './address';
  import { Analyst, MOVES, type Analysis } from './analyst';
  import { collect } from './brought';
  import FromPicture from './FromPicture.svelte';
  import Layout from './Layout.svelte';
  import MoveList from './MoveList.svelte';
  import Notation from './Notation.svelte';
  import { spoken } from './notation';
  import SetUp from './SetUp.svelte';
  import { leaveSteps } from './steps';
  import { Study } from './study';
  import { asNumber, ending, whiteChances, whoIsBetter } from './wording';

  interface Props {
    /** What to begin with, as in its address. It never changes. */
    part?: string;
    /** If that is a game of the player, this one, and how many of its half-moves are on the board. */
    game?: Game;
    ply?: number;
    /** The side at the bottom of the board. */
    orientation: Color;
  }

  let { part, game, ply = 0, orientation = $bindable() }: Props = $props();

  /** How long the board waits before the next move that it plays by itself, in milliseconds. */
  const PAUSE = 1200;

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const names = $derived(texts({ de: deNames, en: enNames }));
  const aftermathTexts = $derived(texts({ de: deAftermath, en: enAftermath }));
  const setUpTexts = $derived(texts({ de: deSetUp, en: enSetUp }));
  const pictureTexts = $derived(texts({ de: dePicture, en: enPicture }));
  const tabNames = $derived(texts({ de: deFrame, en: enFrame }));

  const begin = () =>
    game
      ? Study.ofGame(game.line, collect(location.hash) ?? game.line.at(ply))
      : Study.of(Line.from(positionAt(part)));

  let study = $state.raw(untrack(begin));

  // Players look at a game of theirs from their own side.
  untrack(() => {
    if (game) orientation = game.beginning.player;
  });

  /**
   * Somebody sets up another position, or has brought a file with a picture of one. Until that is
   * there, nothing about this one changes.
   */
  let setUp = $state.raw<'by hand' | File>();

  const line = $derived(study.line);
  /** The position that it is about, also while the board shows how it can go on. */
  const position = $derived(line.position);

  const analyst = new Analyst(engine);
  /** The latest that is known, and about which position. */
  let latest = $state.raw<Analysis & { position: Chess }>();
  /** What is known about this one. While the board plays through a move, nothing about it changes. */
  const analysis = $derived(study.analysis ?? (latest?.position === position ? latest : undefined));

  $effect(() => {
    const asked = position;
    if (setUp || asked.isEnd()) return;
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

  /** Where the moves are. In a window of another size, they stand in other lines. */
  let room = $state.raw<DOMRectReadOnly>();

  /**
   * Keeps the last of these moves that is on the board in sight. Only the list scrolls for that, not
   * the page, and it stays where somebody has scrolled it while the board plays by itself.
   */
  function follow(list: HTMLElement) {
    // When a game comes back, there may be other moves around the same position.
    void [line, room];
    const move = list.querySelector<HTMLElement>('[aria-current]');
    list.scrollTop = move ? move.offsetTop - (list.clientHeight - move.offsetHeight) / 2 : 0;
  }

  /** All moves of the game are there again, and some of them where the button for that has been. */
  async function backToGame() {
    study = study.backToGame();
    beginClicks();
    await tick();
    // Without a mouse, one goes on from the move on the board.
    moves?.querySelector<HTMLElement>('[aria-current]')?.focus();
  }

  function startOver() {
    // Behind another address there is a page of its own. The way back leads to this position then.
    if (part) location.hash = '#analysis';
    else study = begin();
  }

  /** These take the place of each other, and nothing here has an address of its own. */
  function showSetUp(how: typeof setUp) {
    study = study.pause();
    setUp = how;
    beginPage();
  }

  /** Whichever step somebody has got to, the board is there again with all of its moves. */
  function leaveSetUp() {
    showSetUp(undefined);
    leaveSteps();
  }

  let moves = $state<HTMLElement>();
  let input: HTMLInputElement;

  function choose() {
    const [file] = input.files!;
    // Otherwise nothing would happen when somebody chooses the same one again.
    input.value = '';
    if (file) showSetUp(file);
  }

  /** Somebody pastes something or lets go of it here. Whatever is no file is not meant for the app. */
  function take(event: Event, data: DataTransfer | null) {
    const files = [...(data?.files ?? [])];
    // If there is no picture among them, the app says so.
    const file = files.find(({ type }) => type.startsWith('image/')) ?? files[0];
    if (!file) return;
    // Otherwise the browser would show the file instead of the app.
    event.preventDefault();
    showSetUp(file);
  }

  /** The browser lets go of a file only where the page has agreed to that while it was there. */
  function carry(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  /** Somebody has set up this position. The way back leads from there to the one that is here now. */
  function open(position: Chess) {
    const address = addressOf(position);
    if (address !== location.hash) location.replace(address);
    else {
      study = begin();
      showSetUp(undefined);
      history.back();
    }
  }
</script>

<svelte:window
  onpaste={(event) => take(event, event.clipboardData)}
  ondragover={carry}
  ondrop={(event) => take(event, event.dataTransfer)}
/>

<input type="file" accept="image/*" hidden bind:this={input} onchange={choose} />

{#if setUp === 'by hand'}
  <SetUp
    first={study.shown.position}
    bind:orientation
    from={tabNames.analyse}
    onfinish={open}
    oncancel={() => showSetUp(undefined)}
    onleave={leaveSetUp}
  />
{:else if setUp}
  {#key setUp}
    <FromPicture
      file={setUp}
      first={study.shown.position}
      bind:orientation
      from={tabNames.analyse}
      onfinish={open}
      oncancel={() => showSetUp(undefined)}
      onleave={leaveSetUp}
    />
  {/key}
{:else}
  <Layout>
    {#snippet board()}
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
    {/snippet}
    {#snippet rest()}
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
                  aria-label="{spoken(san, t, names)}: {whoIsBetter(
                    finding.score,
                    position.turn,
                    t,
                  )}"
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
      <div class="line">
        <div class="moves" bind:this={moves} bind:contentRect={room} {@attach follow}>
          {#if line.last().ply > 0}
            <MoveList
              {line}
              parting={study.parting}
              onchoose={(ply) => (study = study.goTo(ply))}
            />
          {:else}
            {t.noMoves}
            <button data-command="screenshot" onclick={() => input.click()}>
              {pictureTexts.open}
            </button>
          {/if}
        </div>
        {#if study.parting !== undefined}
          <button class="return" onclick={backToGame}>{t.backToGame}</button>
        {/if}
      </div>
      <div class="buttons">
        <Controls
          bind:line={() => study.shown, (shown) => (study = study.browse(shown))}
          bind:orientation
        />
        <!-- The last one is as far from the others as there is room, because it cannot be undone. -->
        <div class="end">
          <button data-command="setUp" onclick={() => showSetUp('by hand')}>
            {setUpTexts.setUp}
          </button>
          <IconButton
            label={t.startOver}
            command="startOver"
            icon="M5 5v5h5M5.5 10a7.5 7.5 0 1 1-.6 5"
            onclick={startOver}
          />
        </div>
      </div>
    {/snippet}
  </Layout>
{/if}

<style>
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

  .line {
    display: flex;
    flex: 1;
    gap: 0.5rem;
  }

  /* With large letters, there is no room for a button beside the moves. */
  @container (width < 20rem) {
    .line {
      flex-direction: column;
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

  .moves button {
    min-height: 1.75rem;
    padding: 0 0.25rem;
    color: var(--ink);
  }

  .return {
    align-self: flex-start;
    min-height: 2.75rem;
    padding: 0 0.625rem;
    font-size: 0.875rem;
    color: var(--ink);
    background: var(--press);
  }

  /* In the colour in which the board shows the last move */
  .best [aria-pressed='true'] {
    background: var(--range);
  }

  /* Where a system replaces the colours, there are no such grounds. Its own colour for whatever is
     chosen may be hard to tell from the ground, but the two colours of its texts never are. */
  @media (forced-colors: active) {
    .best button,
    .return,
    .end button {
      border: 1px solid;
    }

    .best [aria-pressed='true'] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      /* Not at the edge, where it would look like a part of the page. */
      outline-offset: -4px;
      /* Otherwise the browser puts a ground of its own behind the letters. */
      forced-color-adjust: none;
    }
  }

  /* With large letters, the last two have a row of their own. The first ones reach half a rem further
     than their row says, so that much of the gap is taken. */
  .buttons {
    display: flex;
    flex-wrap: wrap;
    column-gap: 0.75rem;
  }

  .end {
    display: flex;
    flex: 1;
    justify-content: space-between;
    margin-right: -0.5rem;
  }

  /* No wider than its longest word, and no word goes on in the next line. */
  .end button {
    width: min-content;
    hyphens: manual;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    font-size: 0.875rem;
    line-height: 1.2;
    color: var(--ink);
    background: var(--press);
  }
</style>
