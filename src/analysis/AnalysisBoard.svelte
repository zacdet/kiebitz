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
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import { beginClicks, beginPage } from '../page';
  import { addressOf, positionAt } from './address';
  import { Analyst, MOVES, type Analysis } from './analyst';
  import { collect } from './brought';
  import FromPicture from './FromPicture.svelte';
  import Layout from './Layout.svelte';
  import MoveList from './MoveList.svelte';
  import Notation from './Notation.svelte';
  import { spoken } from './notation';
  import { room } from './room';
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
  let place = $state.raw<DOMRectReadOnly>();

  /**
   * Keeps the last of these moves that is on the board in sight. Only the list scrolls for that, not
   * the page, and it stays where somebody has scrolled it while the board plays by itself.
   */
  function follow(list: HTMLElement) {
    // When a game comes back, there may be other moves around the same position.
    void [line, place];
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

  /** Where they begin. As pictures, they stand for a pencil, a photo and a circle. */
  const others = $derived([
    {
      command: 'setUp' as const,
      label: setUpTexts.open,
      icon: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5',
      onclick: () => showSetUp('by hand'),
    },
    {
      command: 'screenshot' as const,
      label: pictureTexts.open,
      icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 8.7v.1',
      onclick: () => input.click(),
    },
    {
      command: 'startOver' as const,
      label: t.startOver,
      icon: 'M5 5v5h5M5.5 10a7.5 7.5 0 1 1-.6 5',
      onclick: startOver,
    },
  ]);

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
    {/snippet}
    {#snippet bar()}
      <!-- The words say the same. -->
      <div class={{ chances: true, turned: orientation === 'black' }} aria-hidden="true">
        <div style:height="{white}%"></div>
      </div>
    {/snippet}
    {#snippet tools()}
      <div class={{ tools: true, rows: room.isMedium }}>
        <div class={{ top: true, crowded: !room.isLarge }}>
          <p role="status" aria-busy={!over && !analysis?.isFinal}>{words}</p>
          <div class="buttons">
            <Controls
              bind:line={() => study.shown, (shown) => (study = study.browse(shown))}
              bind:orientation
            />
            {#if !room.isLarge}
              <div class="others" role="group" aria-label={t.otherPosition}>
                {#each others as other (other.command)}<IconButton {...other} />{/each}
              </div>
            {/if}
          </div>
        </div>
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
      </div>
    {/snippet}
    {#snippet list()}
      <div class="side">
        <div class={{ line: true, large: room.isLarge }}>
          {#if room.isLarge}<h2>{t.moves}</h2>{/if}
          <div class="moves" bind:this={moves} bind:contentRect={place} {@attach follow}>
            {#if line.last().ply > 0}
              <MoveList
                {line}
                parting={study.parting}
                onchoose={(ply) => (study = study.goTo(ply))}
              />
            {:else}
              {t.noMoves}
            {/if}
          </div>
          {#if study.parting !== undefined}
            <div class="return">
              <GreyButton onclick={backToGame}>{t.backToGame}</GreyButton>
            </div>
          {/if}
        </div>
        {#if room.isLarge}
          <Box label={t.otherPosition}>
            {#each others as { command, label, onclick } (command)}
              <BoxRow {command} {onclick}>{label}</BoxRow>
            {/each}
          </Box>
        {/if}
      </div>
    {/snippet}
  </Layout>
{/if}

<style>
  .chances {
    position: absolute;
    inset: 0 0 0 auto;
    display: flex;
    flex-direction: column-reverse;
    width: 0.625rem;
    overflow: hidden;
    border-radius: 0.3125rem;
    background: #3b3b3c;
    /* On a light ground, the white part would have no edge. */
    outline: 1px solid var(--pale);
    outline-offset: -1px;
    forced-color-adjust: none;
  }

  .chances div {
    background: #fafafa;
  }

  .turned {
    flex-direction: column;
  }

  .tools {
    container-type: inline-size;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 0.75rem;
  }

  /* The words get a line of their own unless there is room for the longest of them beside the steps. So
     nothing ever moves. */
  p {
    flex: 1 0 100%;
    margin: 0;
    font-weight: 600;
    line-height: 1.3;
  }

  .buttons {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.25rem 0;
    min-width: 0;
  }

  @container (width >= 28rem) {
    p {
      flex: 1 0 0;
    }

    .buttons {
      flex: none;
      gap: 0.75rem;
    }
  }

  /* With the other buttons there as well, some sentences take two lines, no higher than a button. */
  @container (width >= 28rem) {
    .crowded p {
      font-size: 0.8125rem;
      line-height: 1.15;
    }
  }

  /* With large letters, some of the sentences take two lines, and with even larger ones three, and one
     of the headings two. What stands below them never moves. */
  @container (width < 18rem) {
    p {
      min-height: 2lh;
    }
  }

  @container (width < 12rem) {
    p {
      min-height: 3lh;
    }

    h2 {
      min-height: 2lh;
    }
  }

  /* It may still change its mind. */
  [aria-busy='true'] {
    color: var(--quiet);
  }

  /* On the narrowest phones, a finger needs all of the row, and the edge of the page as well. */
  .others {
    display: flex;
    margin-right: -0.5rem;
  }

  h2 {
    margin: 0.25rem 0 0.125rem;
    font-size: var(--small);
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

  /* Side by side */
  .best {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 4.25rem), 1fr));
    gap: 0.25rem;
  }

  .best li {
    min-height: 2.5rem;
    container-type: inline-size;
  }

  .best button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 2.5rem;
    padding: 0 0.5rem;
    border-radius: 0.625rem;
    line-height: 1.2;
    color: var(--ink);
    background: var(--fill);
  }

  .best button:hover:enabled {
    background: var(--fill-under-mouse);
  }

  @container (width < 9rem) {
    .best button {
      flex-direction: column;
      justify-content: center;
    }
  }

  /* Below each other, they look like a box. */
  .rows h2,
  .large h2 {
    margin: 0.625rem 0.875rem 0.375rem;
    font-size: inherit;
    font-weight: 600;
    color: inherit;
  }

  .rows .best {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    border-radius: 0.75rem;
    background: var(--box);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .rows .best li,
  .rows .best button {
    min-height: 2rem;
  }

  .rows .best li:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  .rows .best button {
    flex-direction: row;
    justify-content: space-between;
    padding: 0 0.875rem;
    border-radius: 0.75rem;
    background: none;
  }

  .rows .best button:hover:enabled {
    background: var(--press);
  }

  .best button:active:enabled,
  .best [aria-pressed='true'],
  .best [aria-pressed='true']:hover:enabled {
    background: var(--down);
  }

  .best [aria-pressed='true'] {
    font-weight: 600;
  }

  .side {
    display: flex;
    flex-direction: column;
    height: 100%;
    container-type: inline-size;
  }

  .line {
    display: flex;
    flex: 1;
    gap: 0.5rem;
    min-height: 5rem;
  }

  /* It scrolls on its own and never makes the page higher. */
  .moves {
    position: relative;
    box-sizing: border-box;
    flex: 1;
    min-height: 3.5rem;
    padding: 0.25rem 0.5rem;
    overflow-y: auto;
    contain: size;
    border-radius: 0.75rem;
    color: var(--quiet);
    background: var(--box);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .return {
    flex: none;
    max-width: 100%;
  }

  /* There, the way back to the game stands at the right of the name, which is as high as that. */
  .large {
    position: relative;
    flex-direction: column;
    gap: 0;
  }

  .large h2 {
    box-sizing: border-box;
    min-height: 1.875rem;
    padding-top: 0.375rem;
    margin-block: 0 0.25rem;
  }

  .large .return {
    position: absolute;
    top: 0;
    right: 0;
  }

  /* With large letters, there is no room for a button beside the moves. */
  @container (width < 18rem) {
    .line:not(.large) {
      flex-direction: column;
    }
  }

  @media (pointer: coarse) {
    .best li,
    .best button,
    .rows .best li,
    .rows .best button,
    .large h2 {
      min-height: 2.75rem;
    }

    .large h2 {
      padding-top: 0.75rem;
    }

    .top {
      row-gap: 0.125rem;
    }
  }

  /* On a phone that is as low as this, the moves need the room more. Screen readers still say it. */
  @media (pointer: coarse) and (height < 42rem) {
    .tools:not(.rows) h2 {
      position: absolute;
      width: 1px;
      height: 1px;
      min-height: 0;
      margin: 0;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .tools:not(.rows) .best {
      margin-top: 0.125rem;
    }
  }

  /* Where a system replaces the colours, there are no such grounds. Its own colour for whatever is
     chosen may be hard to tell from the ground, but the two colours of its texts never are. */
  @media (forced-colors: active) {
    .best button,
    .moves {
      border: 1px solid;
    }

    .best [aria-pressed='true'],
    .best [aria-pressed='true']:hover:enabled {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      /* Not at the edge, where it would look like a part of the page. */
      outline-offset: -4px;
      /* Otherwise the browser puts a ground of its own behind the letters. */
      forced-color-adjust: none;
    }
  }
</style>
