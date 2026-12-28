<script lang="ts">
  import { untrack } from 'svelte';
  import { addressOf } from '../analysis/address';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import type { Game } from './game';
  import Layout from './Layout.svelte';
  import { describeGame } from './wording';

  interface Props {
    /** The game to look at. It never changes. */
    game: Game;
  }

  let { game }: Props = $props();

  const t = $derived(texts({ de, en }));

  /** It opens where the game has begun, so that the player can go through it. */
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
    <p role="status">{game.isOver ? describeGame(game, t) : t.goesOn}</p>
    <div class="buttons">
      <Controls bind:line bind:orientation />
      <!-- While it goes on, nobody gets any help. -->
      {#if game.isOver}<a href={addressOf(line.position)}>{t.analyse}</a>{/if}
    </div>
  {/snippet}
</Layout>

<style>
  p {
    align-content: center;
    min-height: 3rem;
    margin: 0;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
  }

  a {
    margin-left: auto;
    line-height: 2.75rem;
    color: var(--quiet);
  }
</style>
