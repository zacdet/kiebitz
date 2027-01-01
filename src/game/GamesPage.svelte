<script lang="ts">
  import { untrack, type Component } from 'svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/game';
  import deProfile from '../i18n/de/profile';
  import en from '../i18n/en/game';
  import enProfile from '../i18n/en/profile';
  import { texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { visited } from '../page';
  import BoardAndList from '../parts/BoardAndList.svelte';
  import type { Game } from './game';
  import Failure from './Failure.svelte';
  import GameList from './GameList.svelte';
  import { loadGame } from './load';
  import { originOf, placeIn, type Place } from './place';
  import { nameGame } from './wording';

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
  const profileTexts = $derived(texts({ de: deProfile, en: enProfile }));

  /** From a game, one gets back to the others: to all of them, or to those of a file or an opening. */
  function wayBack(address: string) {
    if (address === '#read-in') return { address, name: t.readIn };
    if (address.startsWith('#profile/')) return { address, name: profileTexts.opening };
    return { address: '#games', name: t.yourGames };
  }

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

{#snippet nothing()}{/snippet}

{#if part}
  {#key part}
    {const origin = untrack(() => originOf(visited, placeIn(part).id))}
    <PageName name={t.review} back={wayBack(origin)} isHidden />
    <Loaded load={() => load(part)} failed={t.notLoaded} isCode>
      {#snippet waiting()}
        <!-- As large as that of a review -->
        <div class="look">
          <BoardAndList tools={nothing} list={nothing}>
            {#snippet board()}<EmptyBoard />{/snippet}
          </BoardAndList>
        </div>
      {/snippet}
      {#snippet failing(text, retry)}<Failure {text} {retry} />{/snippet}
      {#snippet children({ View, place, game, openings })}
        {#if game}
          {#if !game.isOver}
            <PageName name={nameGame(game, t)} back={wayBack(origin)} isHidden />
          {/if}
          <View {...place} {game} {openings} />
        {:else}
          <div class="look"><p>{t.notHere}</p></div>
        {/if}
      {/snippet}
    </Loaded>
  {/key}
{:else}
  <GameList />
{/if}
