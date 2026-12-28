<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import GameList from './GameList.svelte';
  import Room from './Room.svelte';

  interface Props {
    /** The id of a game, for whoever wants to look at it again. */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));

  async function load(id: string) {
    const [{ default: GameView }, { keptGame }] = await Promise.all([
      import('./GameView.svelte'),
      import('./kept'),
    ]);
    const game = await keptGame(progress.games, id);
    if (!game && progress.games.notRead)
      throw new Error('Nobody knows whether there is such a game');
    return { GameView, game };
  }
</script>

{#if part}
  {#key part}
    <Room>
      <Loaded load={() => load(part)} failed={t.notLoaded} isCode>
        {#snippet children({ GameView, game })}
          {#if game}<GameView {game} />{:else}<p>{t.notHere}</p>{/if}
        {/snippet}
      </Loaded>
    </Room>
  {/key}
{:else}
  <GameList />
{/if}
