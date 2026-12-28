<script lang="ts">
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { Chess } from 'chessops/chess';
  import { chessgroundDests, chessgroundMove } from 'chessops/compat';
  import { makeBoardFen } from 'chessops/fen';
  import { SquareSet } from 'chessops/squareSet';
  import type { Color, NormalMove, Role, SquareName } from 'chessops/types';
  import { parseSquare } from 'chessops/util';
  import { tick, untrack } from 'svelte';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.brown.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';
  import { toShape, type Mark } from './marks';
  import Promotion from './Promotion.svelte';

  interface Props {
    position: Chess;
    /**
     * The move that led to the position. Castling may be written either way, with the king going to
     * its own target or onto the rook.
     */
    lastMove?: NormalMove | undefined;
    /** The side at the bottom. */
    orientation?: Color;
    /** Whether the player may move the pieces. Drawing is always possible. */
    canMove?: boolean;
    /** What the program shows. The player's own drawings are separate. */
    marks?: Mark[];
    /**
     * The player made a move. It stays on the board only if `position` follows. Castling comes the
     * way it was entered, with the king going to its own target or onto the rook. `normalizeMove`
     * from chessops turns both into the second.
     */
    onmove: (move: NormalMove) => void;
    /** The player begins to draw. */
    ondraw?: () => void;
    /** The player puts the mouse or a finger on the board, to move a piece, to draw, or just so. */
    ontouch?: () => void;
  }

  let {
    position,
    lastMove,
    orientation = 'white',
    canMove = true,
    marks = [],
    onmove,
    ondraw,
    ontouch,
  }: Props = $props();

  let ground: Api;

  /** A pawn that has reached the last rank and waits for the player to choose a piece. */
  let promoting = $state.raw<NormalMove>();

  // Setting the position clears what the player has drawn and is about to move. That must only
  // happen for another position. Read as they are, the props would count as changed whenever
  // anything changes in the state they come from; a derived value only when it is another one.
  const shownPosition = $derived(position);
  const shownMove = $derived(lastMove);

  /** Goes up with every move of the player. */
  let moves = $state(0);

  $effect(() => {
    // After every move as well: the piece goes back unless the position has followed.
    void moves;
    showPosition();
  });

  $effect(() => {
    ground.set({ orientation, movable: { color: canMove ? shownPosition.turn : undefined } });
    if (!canMove) putBack();
  });

  $effect(() => {
    ground.setAutoShapes(marks.map(toShape));
  });

  function mount(element: HTMLElement) {
    // It starts out in its position. Otherwise the pieces would have to move there.
    ground = untrack(() =>
      Chessground(element, {
        fen: makeBoardFen(position.board),
        orientation,
        movable: { free: false, events: { after: moved } },
        premovable: { enabled: false },
      }),
    );
    // It remembers where it is on the screen and does not notice when something pushes it away.
    const forget = () => ground.state.dom.bounds.clear();
    element.addEventListener('mousedown', forget, { capture: true });
    element.addEventListener('touchstart', forget, { capture: true, passive: true });
    // Chessground draws with the right button, and with shift.
    element.addEventListener('pointerdown', ({ button, shiftKey }) => {
      ontouch?.();
      if (button === 2 || shiftKey) ondraw?.();
    });
    return () => {
      // Whatever the player is about to move or draw would otherwise be followed for ever.
      ground.state.draggable.current = undefined;
      ground.state.drawable.current = undefined;
      ground.destroy();
    };
  }

  function showPosition() {
    promoting = undefined;
    ground.cancelMove();
    ground.set({
      fen: makeBoardFen(shownPosition.board),
      turnColor: shownPosition.turn,
      check: shownPosition.isCheck(),
      lastMove: shownMove && chessgroundMove(shownMove),
      movable: { dests: chessgroundDests(shownPosition) },
    });
  }

  /** Puts back the piece that the player is about to move. */
  function putBack() {
    ground.cancelMove();
    if (untrack(() => promoting)) showPosition();
  }

  function moved(from: string, to: string) {
    // The board reports a move with a little delay and may be gone by then.
    if (ground.state.dom.destroyed) return;
    const move = { from: parseSquare(from as SquareName), to: parseSquare(to as SquareName) };
    if (position.board.pawn.has(move.from) && SquareSet.backranks().has(move.to)) promoting = move;
    else void report(move);
  }

  function promote(role: Role) {
    if (promoting) void report({ ...promoting, promotion: role });
  }

  async function report(move: NormalMove) {
    onmove(move);
    // The answer may take a moment. Without this, the piece would go back first.
    await tick();
    // The answer may also be to take the board away, and with it the position. So nothing reads it
    // here, only the effect above, which no longer runs then.
    moves++;
  }
</script>

<div class="frame">
  <div class="board" {@attach mount}></div>
  {#if promoting}
    <Promotion
      square={promoting.to}
      color={position.turn}
      {orientation}
      onchoose={promote}
      oncancel={showPosition}
    />
  {/if}
</div>

<style>
  /* The page may be wider than the height of the window allows the board to be. A system that
     replaces the colours of all pages leaves pictures alone, and the board is one. */
  .frame {
    position: relative;
    max-width: var(--board);
    margin: auto;
    forced-color-adjust: none;
  }

  .board {
    aspect-ratio: 1;
    container-type: inline-size;
  }

  /* Left to itself, the board stays up to 7 pixels short of its frame to get squares of whole dots
     on the screen, and what stands above and below it sticks out. Here it fills the frame. A page
     gets squares of whole pixels by giving it a width that can be divided by 8. */
  .board :global(cg-container) {
    width: 100% !important;
    height: 100% !important;
  }

  /* The brown of Lichess. The board package comes with a greyer one. */
  .board :global(cg-board) {
    background: url('./squares.svg') 0 0 / 25% 25%;
  }

  /* The layers for drawings are as large as the board. Even while one is empty, the browser keeps a
     picture of it in memory. */
  .board :global(cg-container > svg:not(:has(g > *))),
  .board :global(cg-auto-pieces:empty) {
    display: none;
  }

  /* The coordinates go into the corners of the squares along the right and the lower edge. */
  .board :global(coords) {
    font:
      600 clamp(0.5625rem, 2cqw, 0.8125rem) / 1.4 system-ui,
      sans-serif;
    opacity: 1;
  }

  .board :global(coords.ranks) {
    inset: 0 0.2em auto auto;
    width: auto;
  }

  .board :global(coords.files) {
    inset: auto auto 0 0;
    height: auto;
    text-align: left;
    text-transform: none;
  }

  .board :global(coords coord) {
    flex: 1 1 0;
    transform: none;
  }

  .board :global(coords.files coord) {
    padding-left: 0.3em;
  }
</style>
