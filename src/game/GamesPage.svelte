<script lang="ts">
  import type { Component } from 'svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import type { Game } from './game';
  import GameList from './GameList.svelte';
  import { loadGame } from './load';
  import { placeIn, type Place } from './place';
  import Room from './Room.svelte';

  interface Props {
    /** A place in a game, as in `place.ts`, for whoever wants to look at it again. */
    part?: string;
  }

  let { part }: Props = $props();

  interface Shown extends Place {
    game: Game;
    openings?: Openings;
  }

  const t = $derived(texts({ de, en }));

  async function load(part: string) {
    const place = placeIn(part);
    const game = await loadGame(place.id);
    const names = game?.isOver ? loadNames() : undefined;
    // While a game goes on, nobody gets any help.
    const { default: View }: { default: Component<Shown> } = await (game?.isOver
      ? import('../review/GameReview.svelte')
      : import('./GameView.svelte'));
    return { View, place, game, openings: await names };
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
        {#snippet children({ View, place, game, openings })}
          {#if game}<View {...place} {game} {openings} />{:else}<p>{t.notHere}</p>{/if}
        {/snippet}
      </Loaded>
    </Room>
  {/key}
{:else}
  <GameList />
{/if}
