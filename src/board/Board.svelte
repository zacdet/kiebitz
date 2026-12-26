<script lang="ts">
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { Chess } from 'chessops/chess';
  import { chessgroundDests, chessgroundMove } from 'chessops/compat';
  import { makeBoardFen } from 'chessops/fen';
  import type { Color, NormalMove, SquareName } from 'chessops/types';
  import { parseSquare } from 'chessops/util';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.brown.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';

  interface Props {
    position: Chess;
    /** The move that led to the position. */
    lastMove?: NormalMove | undefined;
    /** The side at the bottom. */
    orientation?: Color;
    /** A move the player made on the board. It stays there only if `position` follows. */
    onmove: (move: NormalMove) => void;
  }

  let { position, lastMove, orientation = 'white', onmove }: Props = $props();

  let ground: Api;

  $effect(() => {
    ground.set({
      fen: makeBoardFen(position.board),
      turnColor: position.turn,
      check: position.isCheck(),
      lastMove: lastMove && chessgroundMove(lastMove),
      movable: { color: position.turn, dests: chessgroundDests(position) },
    });
  });

  $effect(() => {
    ground.set({ orientation });
  });

  function mount(element: HTMLElement) {
    ground = Chessground(element, {
      movable: { free: false, events: { after: moved } },
      premovable: { enabled: false },
    });
    return () => ground.destroy();
  }

  function moved(from: string, to: string) {
    onmove({ from: parseSquare(from as SquareName), to: parseSquare(to as SquareName) });
  }
</script>

<div class="board" {@attach mount}></div>

<style>
  .board {
    aspect-ratio: 1;
  }
</style>
