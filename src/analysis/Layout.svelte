<!-- Everything that has to do with the analysis board looks like this. The board has the same place and
     the same size, whatever there is around it. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import BoardAndList from '../parts/BoardAndList.svelte';

  interface Props {
    board: Snippet;
    /** What stands at the edge of the board. Without it, its place stays empty. */
    bar?: Snippet;
    /** All of these are as in BoardAndList.svelte. */
    tools?: Snippet;
    list?: Snippet;
    isLong?: boolean;
    isWide?: boolean;
  }

  let {
    board,
    bar = nothing,
    tools = nothing,
    list = nothing,
    isLong = false,
    isWide = false,
  }: Props = $props();
</script>

{#snippet nothing()}{/snippet}

<div class="look">
  <BoardAndList {board} {bar} {tools} {list} {isLong} {isWide} />
</div>
