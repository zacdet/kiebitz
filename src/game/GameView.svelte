<script lang="ts">
  import { untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import BoardAndText from '../parts/BoardAndText.svelte';
  import type { Game } from './game';

  interface Props {
    /** A game that is not over yet. All there is to see are its moves so far. */
    game: Game;
  }

  let { game }: Props = $props();

  const t = $derived(texts({ de, en }));

  let line = $state.raw(untrack(() => game.line.first()));
  let orientation = $state(untrack(() => game.beginning.player));
</script>

<div class="look">
  <BoardAndText below={{ wide: 3.25, narrow: 3.25, phone: 3.25 }}>
    {#snippet board()}
      <Board
        position={line.position}
        lastMove={line.lastMove}
        {orientation}
        canMove={false}
        onmove={() => {}}
      />
    {/snippet}
    {#snippet text()}
      <div class="row">
        <p role="status">{t.goesOn}</p>
        <Controls bind:line bind:orientation />
      </div>
    {/snippet}
  </BoardAndText>
</div>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    padding-top: 0.25rem;
  }

  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 600;
  }
</style>
