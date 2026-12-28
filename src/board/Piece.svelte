<script lang="ts">
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';
  import type { Color, Role } from 'chessops/types';

  interface Props {
    color: Color;
    role: Role;
  }

  let { color, role }: Props = $props();
</script>

<!-- A piece away from the board, as large as what it stands in. The class cg-wrap brings its
     picture. -->
<div class="cg-wrap"><piece class="{color} {role}"></piece></div>

<style>
  .cg-wrap,
  .cg-wrap piece {
    width: 100%;
    height: 100%;
    /* On the board, every piece is a layer of its own. This one never moves. */
    will-change: auto;
  }
</style>
