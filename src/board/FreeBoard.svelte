<script lang="ts">
  import type { Api } from '@lichess-org/chessground/api';
  import type { Key } from '@lichess-org/chessground/types';
  import type { Board } from 'chessops/board';
  import { makeBoardFen } from 'chessops/fen';
  import type { Color, Piece, Square, SquareName } from 'chessops/types';
  import { makeSquare, parseSquare } from 'chessops/util';
  import { untrack } from 'svelte';
  import Frame from './Frame.svelte';
  import { closeGround, openGround } from './ground';
  import { toShape, type Mark } from './marks';

  interface Props {
    /** What stands on the board. Every change stays there only if this follows. */
    board: Board;
    /** The side at the bottom. */
    orientation?: Color;
    /** Whether somebody may change it. */
    canChange?: boolean;
    marks?: Mark[];
    /** Somebody puts a piece from one square onto another. */
    onmove: (from: Square, to: Square) => void;
    /** Somebody puts a piece onto the board with which `dragIn` has begun. */
    onput: (piece: Piece, square: Square) => void;
    /** Somebody drags a piece off the board. */
    onremove: (square: Square) => void;
    /** If there is one, a tap does not take hold of a piece, but only says on which square it was. */
    ontap?: ((square: Square) => void) | undefined;
  }

  let {
    board,
    orientation = 'white',
    canChange = true,
    marks = [],
    onmove,
    onput,
    onremove,
    ontap,
  }: Props = $props();

  let ground: Api;

  const pieces = $derived(makeBoardFen(board));

  $effect(showPieces);

  function showPieces() {
    ground.cancelMove();
    ground.set({ fen: pieces, lastMove: undefined });
  }

  $effect(() => {
    ground.set({
      orientation,
      movable: { color: canChange ? 'both' : undefined },
      selectable: { enabled: !ontap },
    });
    // The next tap may mean something else than the last one.
    ground.cancelMove();
  });

  $effect(() => {
    ground.setAutoShapes(marks.map(toShape));
  });

  function mount(element: HTMLElement) {
    ground = untrack(() =>
      openGround(element, {
        fen: pieces,
        orientation,
        autoCastle: false,
        highlight: { lastMove: false, check: false },
        movable: { free: true },
        premovable: { enabled: false },
        draggable: { deleteOnDropOff: true },
        drawable: { enabled: false },
      }),
    );
    element.addEventListener('mousedown', letGo, { capture: true });
    element.addEventListener('touchstart', letGo, { capture: true, passive: true });
    followTaps(element);
    return () => closeGround(ground);
  }

  /**
   * Whoever takes hold of a piece may be about to drag it away. If another one has been tapped before,
   * Chessground would first put that one here, and this one would be gone.
   */
  function letGo(event: MouseEvent | TouchEvent) {
    const { clientX, clientY } = 'touches' in event ? event.touches[0]! : event;
    const square = ground.getKeyAtDomPos([clientX, clientY]);
    const { pieces, selected } = ground.state;
    if (square && square !== selected && pieces.has(square)) ground.selectSquare(null);
  }

  const squareOf = (key: Key): Square => parseSquare(key as SquareName);

  /**
   * Finds out what somebody has just done. Chessground says so as well, but only a moment later. By
   * then, the next piece may already be on its way, and setting the pieces would take it away again.
   */
  function look() {
    const [from, to] = ground.state.lastMove ?? [];
    if (from && to) onmove(squareOf(from), squareOf(to));
    else if (from) {
      const { color, role } = ground.state.pieces.get(from)!;
      onput({ color, role }, squareOf(from));
    } else {
      const removed = [...board.occupied].find((at) => !ground.state.pieces.has(makeSquare(at)));
      if (removed === undefined) return;
      onremove(removed);
    }
    // What stands there now is up to `board`, also where that is the same as before. And Chessground
    // plays chess: a pawn that somebody only puts onto another file may have taken one in passing.
    showPieces();
  }

  /**
   * With a finger on a piece, Chessground lets no click through. So a tap is whatever goes down on a
   * square and up again without having left it.
   */
  function followTaps(element: HTMLElement) {
    let pressed: Key | undefined;
    const under = ({ clientX, clientY }: PointerEvent) => ground.getKeyAtDomPos([clientX, clientY]);
    const forget = () => (pressed = undefined);
    element.addEventListener('pointerdown', (event) => {
      // Something may have pushed the board away since the last time.
      ground.state.dom.bounds.clear();
      pressed = event.isPrimary && event.button === 0 ? under(event) : undefined;
    });
    element.addEventListener('pointermove', (event) => {
      if (under(event) !== pressed) forget();
    });
    element.addEventListener('pointerleave', forget);
    element.addEventListener('pointercancel', forget);
    element.addEventListener('pointerup', (event) => {
      const tapped = under(event) === pressed ? pressed : undefined;
      forget();
      if (tapped) ontap?.(squareOf(tapped));
    });
  }

  /**
   * Somebody drags a piece onto the board that lies next to it. From here on, the board follows the
   * mouse or the finger.
   */
  export function dragIn(piece: Piece, event: PointerEvent) {
    ground.state.dom.bounds.clear();
    ground.dragNewPiece(piece, event, true);
  }
</script>

<!-- Chessground listens to the board and to the page, which both hear of everything before the window
     does. A tap moves a piece when it begins, and dragging does so when it ends. -->
<svelte:window onmousedown={look} ontouchstart={look} onmouseup={look} ontouchend={look} />

<Frame {mount} />
