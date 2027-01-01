<!-- Everything that has to do with the analysis board looks like this. The board has the same place and
     the same size, whatever there is around it. -->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import BoardAndList from '../parts/BoardAndList.svelte';

  /** Without a bar at the edge of the board, its place stays empty. */
  let { bar = nothing, ...rest }: ComponentProps<typeof BoardAndList> = $props();
</script>

{#snippet nothing()}{/snippet}

<BoardAndList {bar} {...rest} />
