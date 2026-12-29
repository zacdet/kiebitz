<script lang="ts">
  import type { Component } from 'svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import type { Game } from './game';
  import GameList from './GameList.svelte';
  import Room from './Room.svelte';

  interface Props {
    /** The id of a game, for whoever wants to look at it again. */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));

  async function load(id: string) {
    const { keptGame } = await import('./kept');
    const game = await keptGame(progress.games, id);
    if (!game && progress.games.notRead)
      throw new Error('Nobody knows whether there is such a game');
    // While a game goes on, nobody gets any help.
    const { default: View }: { default: Component<{ id: string; game: Game }> } =
      await (game?.isOver ? import('../review/GameReview.svelte') : import('./GameView.svelte'));
    return { View, game };
  }
</script>

{#if part}
  {#key part}
    <Room isLong>
      <Loaded load={() => load(part)} failed={t.notLoaded} isCode>
        {#snippet children({ View, game })}
          {#if game}<View id={part} {game} />{:else}<p>{t.notHere}</p>{/if}
        {/snippet}
      </Loaded>
    </Room>
  {/key}
{:else}
  <GameList />
{/if}
