<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { SquareSet } from 'chessops/squareSet';
  import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
  import { squareFile } from 'chessops/util';
  import { untrack } from 'svelte';
  import FlipButton from '../board/FlipButton.svelte';
  import FreeBoard from '../board/FreeBoard.svelte';
  import IconButton from '../board/IconButton.svelte';
  import type { Mark } from '../board/marks';
  import PieceDrawing from '../board/Piece.svelte';
  import deAnalysis from '../i18n/de/analysis';
  import deBoard from '../i18n/de/board';
  import de from '../i18n/de/setup';
  import deNames from '../i18n/de/why';
  import enAnalysis from '../i18n/en/analysis';
  import enBoard from '../i18n/en/board';
  import en from '../i18n/en/setup';
  import enNames from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import { beginPage } from '../page';
  import { Draft } from './draft';
  import type { Setting } from './flaw';
  import Layout from './Layout.svelte';
  import { whatIsWrong } from './wording';

  interface Props {
    /** What it begins with. That may be impossible, and it may leave open who is to move. */
    first: Setting;
    /** The side at the bottom of the board. */
    orientation: Color;
    /** Somebody has set up a position, and it can come up in a game. */
    onfinish: (position: Chess) => void;
    oncancel: () => void;
  }

  let { first, orientation = $bindable(), onfinish, oncancel }: Props = $props();

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const names = $derived(texts({ de: deNames, en: enNames }));
  const sides = $derived(texts({ de: deAnalysis, en: enAnalysis }));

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

  /** What a tap on a square does: it puts this piece there, or takes away whatever stands there. */
  let tool = $state.raw<Piece | 'remove'>();

  /** The position is there, and the app asks who can still castle. */
  let isAsking = $state(false);
  /** The rooks with which somebody can. Nobody can unless it is said. */
  let castling = $state.raw(SquareSet.empty());

  const toMove = $derived(draft.turn === 'white' ? boardTexts.whiteToMove : boardTexts.blackToMove);
  const words = $derived.by(() => {
    if (isAsking) return `${toMove}. ${t.whatIsTrue}`;
    return flaw ? whatIsWrong(flaw, t, sides) : t.howTo;
  });
  const marks = $derived(
    [...(flaw?.squares ?? [])].map((square): Mark => ({ kind: 'circle', square })),
  );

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
    freeBoard.take(pressed.piece, event);
    pressed = undefined;
  }

  const release = () => (pressed = undefined);

  const choose = (other: Piece | 'remove') => (tool = tool === other ? undefined : other);

  function use(square: Square) {
    if (tool) draft = tool === 'remove' ? draft.remove(square) : draft.put(tool, square);
  }

  function finish() {
    if (flaw) return;
    if (isAsking || draft.castlingRooks.isEmpty()) onfinish(draft.position(castling));
    else ask(true);
  }

  /** The question comes in place of the pieces, and goes again. */
  function ask(asks: boolean) {
    isAsking = asks;
    beginPage();
  }
</script>

<svelte:window onpointermove={drag} onpointerup={release} onpointercancel={release} />

<Layout>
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
    <div class="head">
      <p role="status">{words}</p>
      <button class="primary" aria-disabled={!!flaw} onclick={finish}>{t.done}</button>
    </div>
    {#if isAsking}
      <div class="castling">
        {#each draft.castlingRooks as rook (rook)}
          {const way = $derived(squareFile(rook) === 0 ? t.castlesLong : t.castlesShort)}
          <label>
            <input
              type="checkbox"
              checked={castling.has(rook)}
              onchange={() => (castling = castling.toggle(rook))}
            />
            {way.replace('{side}', sides[draft.board.getColor(rook)!])}
          </label>
        {/each}
      </div>
      <div class="tools">
        <button onclick={() => ask(false)}>{boardTexts.back}</button>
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
        <button onclick={() => (draft = Draft.start())}>{t.start}</button>
        <button onclick={() => (draft = draft.clear())}>{t.clear}</button>
        <div class="end">
          <FlipButton bind:orientation />
          <IconButton label={boardTexts.cancel} icon="M6 6l12 12M18 6L6 18" onclick={oncancel} />
        </div>
      </div>
    {/if}
  {/snippet}
</Layout>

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

  /* With large letters, all of that takes more rows. */
  @container (width < 21.5rem) {
    p {
      min-height: 3lh;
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
      min-height: 4lh;
    }

    .side {
      grid-template-columns: 1fr;
    }
  }
</style>
