<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import type { SquareSet } from 'chessops/squareSet';
  import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
  import { opposite, squareFile, squareRank } from 'chessops/util';
  import { untrack } from 'svelte';
  import FlipButton from '../board/FlipButton.svelte';
  import FreeBoard from '../board/FreeBoard.svelte';
  import IconButton from '../board/IconButton.svelte';
  import type { Mark } from '../board/marks';
  import PieceDrawing from '../board/Piece.svelte';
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
  import { Draft } from './draft';
  import type { Setting } from './flaw';
  import Layout from './Layout.svelte';
  import Picture from './Picture.svelte';
  import { canStillCastle, whatIsWrong, whatStandsThere } from './wording';

  interface Props {
    /**
     * What it begins with. That may be impossible, and it may leave open who is to move. If it comes
     * from a picture, somebody has to look at the squares in `doubts` before it counts.
     */
    first: Setting & { doubts?: SquareSet };
    /**
     * The picture it comes from, and where the board is on it. It stays there to compare. The app may
     * not be certain who sits at the bottom, or whether it knows such a board at all.
     */
    picture?:
      { excerpt: Excerpt; board: Area; isViewSure: boolean; isUnusual: boolean } | undefined;
    /** The side at the bottom of the board. */
    orientation: Color;
    /**
     * Somebody has set up a position, and it can come up in a game. In the history, whatever comes
     * then has to take the place of this, as with `location.replace`.
     */
    onfinish: (position: Chess) => void;
    /** Somebody goes back to where they came from. */
    oncancel: () => void;
  }

  let { first, picture, orientation = $bindable(), onfinish, oncancel }: Props = $props();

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

  let draft = $state.raw(untrack(() => Draft.of(first)));
  const flaw = $derived(draft.flaw);
  const position = $derived(draft.position());

  /** What a tap on a square does: it puts this piece there, or takes away whatever stands there. */
  let tool = $state.raw<Piece | 'remove'>();

  /** The position is there, and the app asks who can still castle. */
  let isAsking = $state(false);

  /** Somebody has to say whether the right side sits at the bottom. */
  let isViewOpen = $state(untrack(() => !!picture && !picture.isViewSure));
  /** Somebody has to compare every square with the picture. */
  let isAllOpen = $state(untrack(() => !!picture?.isUnusual));

  /** Where a square is on the screen, from the upper left corner of the board on. */
  const place = (square: Square) =>
    orientation === 'white'
      ? { column: squareFile(square), row: 7 - squareRank(square) }
      : { column: 7 - squareFile(square), row: squareRank(square) };

  /** What a picture leaves open, the app asks one after the other. This square is the next one. */
  const doubt = $derived.by(() => {
    if (isViewOpen) return undefined;
    const inOrder = (square: Square) => 8 * place(square).row + place(square).column;
    return [...draft.doubts].sort((a, b) => inOrder(a) - inOrder(b))[0];
  });
  const hasOpen = $derived(isViewOpen || doubt !== undefined || isAllOpen);

  const toMove = $derived(draft.turn === 'white' ? boardTexts.whiteToMove : boardTexts.blackToMove);
  const words = $derived.by(() => {
    if (isAsking) return `${toMove}. ${t.whatIsTrue}`;
    if (isViewOpen)
      return orientation === 'white' ? pictureTexts.whiteBelow : pictureTexts.blackBelow;
    if (doubt !== undefined) return whatStandsThere(draft.board.get(doubt), pictureTexts, names);
    if (isAllOpen) return pictureTexts.unusual;
    if (flaw) return whatIsWrong(flaw, t, sides);
    return picture ? pictureTexts.compare : t.howTo;
  });
  const marks = $derived.by((): Mark[] => {
    const circles = hasOpen ? (doubt === undefined ? [] : [doubt]) : [...(flaw?.squares ?? [])];
    return [
      ...circles.map((square): Mark => ({ kind: 'circle', square })),
      ...[...draft.doubts].map((square): Mark => ({ kind: 'unsure', square })),
    ];
  });

  /** Where the same square is on the picture. */
  const look = $derived.by((): Area | undefined => {
    if (!picture || doubt === undefined) return undefined;
    const { x, y, width, height } = picture.board;
    const { column, row } = place(doubt);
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
    isViewOpen = false;
  }

  function clear() {
    draft = draft.clear();
    isViewOpen = isAllOpen = false;
  }

  /** Somebody says that it is right, whatever the app asks about, or that all of it is. */
  function agree({ detail }: MouseEvent) {
    // The second click of a double click is not meant for the next question.
    if (detail > 1) return;
    if (isViewOpen) isViewOpen = false;
    else if (doubt !== undefined) draft = draft.confirm(doubt);
    else if (isAllOpen) isAllOpen = false;
    else finish();
  }

  /** The question and the pieces take the place of each other. */
  function showQuestion(isShown: boolean) {
    isAsking = isShown;
    beginPage();
  }

  // Neither of them has an address of its own, but each has a place in the history. So the way back
  // leads from the question to the pieces, and from there out of here. Only a click may add such a
  // place. If a page adds one by itself, the button of the browser passes over where the page was
  // before that, and may lead out of the app.
  const address = location.hash;
  const enter = (place: 'pieces' | 'question') => history.pushState(place, '');
  // Whoever loads the page again, or comes back from another one, is still at one of these places,
  // although nothing is left of what they have set up.
  if (history.state) history.replaceState('pieces', '');
  else enter('pieces');

  const hasQuestion = $derived(!!position && draft.castlingRooks.nonEmpty());

  /** What somebody has set up, as soon as nothing is left to ask. */
  let finished: Chess | undefined;

  function finish() {
    if (!position || finished) return;
    if (hasQuestion && !isAsking) {
      enter('question');
      showQuestion(true);
      return;
    }
    finished = position;
    // It takes the place of the pieces, and from the question that is one step back.
    if (isAsking) history.back();
    else handOver(position);
  }

  function handOver(position: Chess) {
    // From now on, this place is about something else. WebKit would not notice that by itself.
    history.replaceState(null, '');
    onfinish(position);
  }

  /** The way through the history has led to one of these places, or out of here. */
  function arrive({ state }: PopStateEvent) {
    // It may also have led to another page.
    if (location.hash !== address) return;
    if (finished) handOver(finished);
    else if (state === 'pieces') showQuestion(false);
    else if (state !== 'question') oncancel();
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
          <Picture excerpt={picture.excerpt} boards={[picture.board]} {look} />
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
    <button class="primary" aria-disabled={!hasOpen && !!flaw} onclick={agree}>
      {hasOpen ? pictureTexts.right : t.done}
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
      {#if !picture}<button onclick={() => (draft = Draft.start())}>{t.start}</button>{/if}
      <button onclick={clear}>{t.clear}</button>
      <!-- Next to a picture, the board has to stay as it is there. -->
      {#if picture}<button onclick={turnAround}>{pictureTexts.turnAround}</button>{/if}
      <div class="end">
        {#if !picture}<FlipButton bind:orientation />{/if}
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
    top: calc(min(100cqw, var(--board) + var(--bar)) - var(--bar));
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
