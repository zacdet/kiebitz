<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
  import { opposite, squareFile, squareRank } from 'chessops/util';
  import { untrack } from 'svelte';
  import FlipButton from '../board/FlipButton.svelte';
  import FreeBoard from '../board/FreeBoard.svelte';
  import IconButton from '../board/IconButton.svelte';
  import type { Mark } from '../board/marks';
  import PieceDrawing from '../board/Piece.svelte';
  import PageName from '../frame/PageName.svelte';
  import deAnalysis from '../i18n/de/analysis';
  import deBoard from '../i18n/de/board';
  import dePicture from '../i18n/de/picture';
  import de from '../i18n/de/setup';
  import deNames from '../i18n/de/why';
  import enAnalysis from '../i18n/en/analysis';
  import enBoard from '../i18n/en/board';
  import enPicture from '../i18n/en/picture';
  import en from '../i18n/en/setup';
  import enNames from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import type { Area, Excerpt } from '../image';
  import { beginPage } from '../page';
  import { Draft, type Open } from './draft';
  import type { Setting } from './flaw';
  import Layout from './Layout.svelte';
  import Picture from './Picture.svelte';
  import { addStep, currentStep, goToFirst, replaceStep } from './steps';
  import { canStillCastle, whatIsWrong, whatStandsThere } from './wording';

  interface Props {
    /** What it begins with. That may be impossible, and it may leave open who is to move. */
    first: Setting;
    /**
     * A picture of the position. It stays there to compare. If the app has read it, this says where
     * the board is, and somebody has to look at everything that is still open.
     */
    picture?: { excerpt: Excerpt; reading?: { board: Area } & Open } | undefined;
    /** The side at the bottom of the board. */
    orientation: Color;
    /**
     * Somebody has set up a position, and it can come up in a game. In the history, whatever comes
     * then has to take the place of this, as with `location.replace`.
     */
    onfinish: (position: Chess) => void;
    /** What the page is called from which they came. */
    from: string;
    /** Somebody goes back to it. */
    oncancel: () => void;
    /** Somebody goes back to the analysis board, whatever was before this. */
    onleave: () => void;
  }

  let {
    first,
    picture,
    orientation = $bindable(),
    from,
    onfinish,
    oncancel,
    onleave,
  }: Props = $props();

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const names = $derived(texts({ de: deNames, en: enNames }));
  const sides = $derived(texts({ de: deAnalysis, en: enAnalysis }));
  const pictureTexts = $derived(texts({ de: dePicture, en: enPicture }));

  /** All the pieces there are. */
  const box = COLORS.map((color) => ({
    color,
    pieces: (['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'] as const).map((role): Piece => ({
      color,
      role,
    })),
  }));

  /** What the app has read. */
  const reading = $derived(picture?.reading);

  let draft = $state.raw(untrack(() => Draft.of(first, reading)));
  const flaw = $derived(draft.flaw);
  const position = $derived(draft.position());

  /** What a tap on a square does: it puts this piece there, or takes away whatever stands there. */
  let tool = $state.raw<Piece | 'remove'>();

  /** The position is there, and the app asks who can still castle. */
  let isAsking = $state(false);

  /** What the app asks about next, as long as the picture leaves something open. */
  const doubt = $derived(draft.doubt(orientation));
  /** The square, if it is about one. */
  const doubted = $derived(typeof doubt === 'number' ? doubt : undefined);

  const toMove = $derived(draft.turn === 'white' ? boardTexts.whiteToMove : boardTexts.blackToMove);
  const words = $derived.by(() => {
    if (isAsking) return `${toMove}. ${t.whatIsTrue}`;
    if (doubt === 'view')
      return orientation === 'white' ? pictureTexts.whiteBelow : pictureTexts.blackBelow;
    if (doubt === 'all') return pictureTexts.unusual;
    if (doubt !== undefined) return whatStandsThere(draft.board.get(doubt), pictureTexts, names);
    if (flaw) return whatIsWrong(flaw, t, sides);
    return reading ? pictureTexts.compare : t.howTo;
  });
  const marks = $derived.by((): Mark[] => {
    const wrong = doubt === undefined ? [...(flaw?.squares ?? [])] : [];
    const circles = doubted === undefined ? wrong : [doubted];
    return [
      ...circles.map((square): Mark => ({ kind: 'circle', square })),
      ...[...draft.unsure].map((square): Mark => ({ kind: 'unsure', square })),
    ];
  });

  /** Where the same square is on the picture. */
  const look = $derived.by((): Area | undefined => {
    if (!reading || doubted === undefined) return undefined;
    const { x, y, width, height } = reading.board;
    const [file, rank] = [squareFile(doubted), squareRank(doubted)];
    const [column, row] = orientation === 'white' ? [file, 7 - rank] : [7 - file, rank];
    const square = { width: width / 8, height: height / 8 };
    return { x: x + column * square.width, y: y + row * square.height, ...square };
  });

  let freeBoard: FreeBoard;

  /** A piece in the box on which somebody has put the mouse or a finger, and where. */
  let pressed: { piece: Piece; x: number; y: number } | undefined;

  /** So many pixels something may move and still be a tap. */
  const TAP = 5;

  function press(piece: Piece, { isPrimary, button, clientX: x, clientY: y }: PointerEvent) {
    if (isPrimary && button === 0) pressed = { piece, x, y };
  }

  /** From here on, it is no tap any more: the piece follows. */
  function drag(event: PointerEvent) {
    if (!pressed) return;
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < TAP) return;
    freeBoard.dragIn(pressed.piece, event);
    pressed = undefined;
  }

  const release = () => (pressed = undefined);

  const choose = (other: Piece | 'remove') => (tool = tool === other ? undefined : other);

  function use(square: Square) {
    if (tool) draft = tool === 'remove' ? draft.remove(square) : draft.put(tool, square);
  }

  /** All pieces stay where they are on the screen, but the other side sits at the bottom. */
  function turnAround() {
    draft = draft.turnAround();
    orientation = opposite(orientation);
  }

  /** Somebody says that it is right, whatever the app asks about, or that all of it is. */
  function agree({ detail }: MouseEvent) {
    // The second click of a double click is not meant for the next question, a third one is.
    if (detail === 2) return;
    if (doubt === undefined) finish();
    else draft = draft.confirm(doubt);
  }

  /** The question and the pieces take the place of each other. */
  function showQuestion(isShown: boolean) {
    isAsking = isShown;
    beginPage();
  }

  const address = location.hash;
  // Whoever loads the page again, or comes back from another one, is still at one of the steps,
  // although nothing is left of what they have set up. And from a picture, FromPicture.svelte has
  // already led here.
  if (currentStep()) replaceStep('pieces');
  else addStep('pieces');

  const hasQuestion = $derived(!!position && draft.castlingRooks.nonEmpty());

  /** What somebody has set up, as soon as nothing is left to ask. */
  let finished: Chess | undefined;

  function finish() {
    if (!position || finished) return;
    if (hasQuestion && !isAsking) {
      addStep('question');
      showQuestion(true);
      return;
    }
    finished = position;
    // It takes the place of the first step, and none of the others is on the way back any more.
    if (!goToFirst()) handOver(position);
  }

  function handOver(position: Chess) {
    // From now on, this place is about something else. WebKit would not notice that by itself.
    history.replaceState(null, '');
    onfinish(position);
  }

  /** The way through the history has led to one of these steps, or out of here. */
  function arrive() {
    // It may also have led to another page.
    if (location.hash !== address) return;
    const step = currentStep();
    if (finished) handOver(finished);
    else if (step === 'pieces') showQuestion(false);
    else if (step !== 'question') oncancel();
    // The pieces may stand somewhere else by now, and leave nothing to ask.
    else if (hasQuestion) showQuestion(true);
    else history.back();
  }

  // Both show at once what comes next. A second click would lead one step too far.
  function reopen() {
    showQuestion(false);
    history.back();
  }

  function cancel() {
    oncancel();
    history.back();
  }
</script>

<svelte:window
  onpointermove={drag}
  onpointerup={release}
  onpointercancel={release}
  onpopstate={arrive}
/>

<PageName
  name={t.setUp}
  back={isAsking ? { name: t.pieces, go: reopen } : { name: from, go: cancel }}
  toFirst={onleave}
  isHidden
/>
<Layout isLong={!!picture}>
  {#snippet board()}
    <FreeBoard
      bind:this={freeBoard}
      board={draft.board}
      {orientation}
      canChange={!isAsking}
      {marks}
      onmove={(from, to) => (draft = draft.move(from, to))}
      onput={(piece, square) => (draft = draft.put(piece, square))}
      onremove={(square) => (draft = draft.remove(square))}
      ontap={tool && !isAsking ? use : undefined}
    />
  {/snippet}
  {#snippet rest()}
    {#if picture}
      <div class="beside">
        <div class="controls">{@render controls()}</div>
        <div class="picture">
          <Picture excerpt={picture.excerpt} boards={reading ? [reading.board] : []} {look} />
        </div>
      </div>
    {:else}
      {@render controls()}
    {/if}
  {/snippet}
</Layout>

{#snippet controls()}
  <div class="head">
    <p role="status">{words}</p>
    <button class="primary" aria-disabled={doubt === undefined && !!flaw} onclick={agree}>
      {doubt === undefined ? t.done : pictureTexts.right}
    </button>
  </div>
  {#if isAsking}
    <div class="castling">
      {#each draft.castlingRooks as rook (rook)}
        <label>
          <input
            type="checkbox"
            checked={draft.castling.has(rook)}
            onchange={() => (draft = draft.toggleCastling(rook))}
          />
          {canStillCastle(rook, t, sides)}
        </label>
      {/each}
    </div>
    <div class="tools">
      <button onclick={reopen}>{boardTexts.back}</button>
    </div>
  {:else}
    <div class="box">
      {#each box as { color, pieces } (color)}
        <div class="side">
          <div class="pieces" role="group" aria-label={sides[color]}>
            {#each pieces as piece (piece)}
              <button
                aria-label={names[piece.role]}
                aria-pressed={tool === piece}
                onpointerdown={(event) => press(piece, event)}
                onclick={() => choose(piece)}
              >
                <PieceDrawing {...piece} />
              </button>
            {/each}
          </div>
          <label>
            <input
              type="radio"
              name="turn"
              checked={draft.turn === color}
              onchange={() => (draft = draft.withTurn(color))}
            />
            <span>{color === 'white' ? boardTexts.whiteToMove : boardTexts.blackToMove}</span>
          </label>
        </div>
      {/each}
    </div>
    <div class="tools">
      <button aria-pressed={tool === 'remove'} onclick={() => choose('remove')}>
        {t.remove}
      </button>
      {#if !reading}<button onclick={() => (draft = Draft.start())}>{t.start}</button>{/if}
      <button onclick={() => (draft = draft.clear())}>{t.clear}</button>
      <!-- What comes from a picture has to stay as it is there. -->
      {#if reading}<button onclick={turnAround}>{pictureTexts.turnAround}</button>{/if}
      <div class="end">
        {#if !reading}<FlipButton bind:orientation />{/if}
        <IconButton label={boardTexts.cancel} icon="M6 6l12 12M18 6L6 18" onclick={cancel} />
      </div>
    </div>
  {/if}
{/snippet}

<style>
  .head {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  /* Always as high as the longest of the sentences, so that nothing below it ever moves. */
  p {
    flex: 1;
    min-height: 2lh;
    margin: 0;
  }

  .primary[aria-disabled='true'],
  .primary[aria-disabled='true']:hover {
    opacity: 0.35;
    cursor: default;
  }

  .box,
  .castling {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    column-gap: 0.5rem;
  }

  .castling {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
  }

  .side {
    display: grid;
    grid-template-columns: minmax(0, 16.5rem) minmax(min-content, 1fr);
  }

  .pieces {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    align-items: center;
    /* Otherwise the pieces in it would lie above a board that covers them. */
    isolation: isolate;
  }

  /* The pieces are drawn for light and dark squares, and one has to see those of both sides. So the
     ground is the same in the light and in the dark, and the ring around the focus as well. */
  .pieces button {
    --focus: #2d6a33;
    aspect-ratio: 1;
    min-width: 0;
    padding: 0.125rem;
    border-radius: 0;
    background: #c9c9c8;
    /* Otherwise a finger that drags a piece would scroll the page. */
    touch-action: none;
    forced-color-adjust: none;
  }

  .pieces button:hover {
    background: #dcdcdb;
  }

  .pieces [aria-pressed='true'],
  .pieces [aria-pressed='true']:hover {
    background: linear-gradient(var(--range), var(--range)), #c9c9c8;
  }

  /* Whoever needs strong contrasts could hardly tell these two grounds apart. */
  @media (forced-colors: active) {
    .pieces [aria-pressed='true'] {
      box-shadow: inset 0 0 0 3px #000;
    }
  }

  label {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2.75rem;
    font-size: 0.875rem;
    line-height: 1.2;
    text-wrap: balance;
  }

  .side label {
    padding-left: 0.25rem;
  }

  input {
    flex: none;
    margin: 0;
    accent-color: var(--ink);
  }

  .tools {
    display: flex;
    gap: 0.25rem;
    margin-right: -0.5rem;
  }

  .tools > button {
    min-height: 2.75rem;
    padding: 0 0.5rem;
    font-size: 0.875rem;
    line-height: 1.2;
    color: var(--ink);
    background: var(--press);
  }

  .tools > [aria-pressed='true'] {
    background: var(--range);
  }

  /* As on the analysis board, where it says why */
  @media (forced-colors: active) {
    .tools > button {
      border: 1px solid;
    }

    .tools > [aria-pressed='true'] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }

  .end {
    display: flex;
    margin-left: auto;
  }

  /* AnalysisPage.svelte knows where there is most room for the picture. */
  .beside {
    flex: 1;
    display: var(--scrolls, grid);
    flex-direction: column;
    grid-template: var(--with-picture);
    gap: 0.5rem;
  }

  .controls {
    display: var(--parts, flex);
    flex-direction: column;
    gap: 0.5rem;
  }

  /* Where the board stays in sight, so does the question, right below it. */
  .controls .head {
    position: var(--stays, static);
    top: calc(var(--header) + min(100cqw, var(--board) + var(--bar)) - var(--bar));
    z-index: 1;
    background: var(--ground);
  }

  .picture {
    aspect-ratio: var(--picture);
  }

  /* With large letters, all of that takes more rows. */
  @container (width < 21.5rem) {
    p {
      min-height: 3lh;
    }

    /* There, it would leave no room for the picture. */
    .controls .head {
      position: static;
    }

    .tools {
      flex-wrap: wrap;
    }
  }

  @container (width < 18rem) {
    .head {
      flex-wrap: wrap;
    }

    p {
      flex-basis: 100%;
    }

    .side {
      grid-template-columns: 1fr;
    }
  }
</style>
