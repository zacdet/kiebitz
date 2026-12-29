<script lang="ts">
  import type { Component } from 'svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { progress } from '../progress';
  import type { Game } from './game';
  import GameList from './GameList.svelte';
  import Room from './Room.svelte';

  interface Props {
    /** The id of a game, for whoever wants to look at it again. */
    part?: string;
  }

  let { part }: Props = $props();

  interface Shown {
    id: string;
    game: Game;
    openings?: Openings;
  }

  const t = $derived(texts({ de, en }));

  async function load(id: string) {
    const { keptGame } = await import('./kept');
    const game = await keptGame(progress.games, id);
    if (!game && progress.games.notRead)
      throw new Error('Nobody knows whether there is such a game');
    const names = game?.isOver ? loadNames() : undefined;
    // While a game goes on, nobody gets any help.
    const { default: View }: { default: Component<Shown> } = await (game?.isOver
      ? import('../review/GameReview.svelte')
      : import('./GameView.svelte'));
    return { View, game, openings: await names };
  }

  /** The names of openings, for the review. If one came later, the moves would have to make room for it. */
  const loadNames = () =>
    import('../openings/load')
      .then(({ loadOpenings }) => loadOpenings())
      // Without them, there is just one line less.
      .catch(() => undefined);
</script>

{#if part}
  {#key part}
    <Room isLong>
      <Loaded load={() => load(part)} failed={t.notLoaded} isCode>
        {#snippet children({ View, game, openings })}
          {#if game}<View id={part} {game} {openings} />{:else}<p>{t.notHere}</p>{/if}
        {/snippet}
      </Loaded>
    </Room>
  {/key}
{:else}
  <GameList />
{/if}
