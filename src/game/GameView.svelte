<script lang="ts">
  import { untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import type { Game } from './game';
  import Layout from './Layout.svelte';

  interface Props {
    /** A game that is not over yet. All there is to see are its moves so far. */
    game: Game;
  }

  let { game }: Props = $props();

  const t = $derived(texts({ de, en }));

  let line = $state.raw(untrack(() => game.line.first()));
  let orientation = $state(untrack(() => game.beginning.player));
</script>

<Layout>
  {#snippet board()}
    <Board
      position={line.position}
      lastMove={line.lastMove}
      {orientation}
      canMove={false}
      onmove={() => {}}
    />
  {/snippet}
  {#snippet rest()}
    <p role="status">{t.goesOn}</p>
    <Controls bind:line bind:orientation />
  {/snippet}
</Layout>

<style>
  p {
    align-content: center;
    min-height: 3rem;
    margin: 0;
  }
</style>
