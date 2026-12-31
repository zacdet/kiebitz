<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';
  import Failure from './Failure.svelte';

  const t = $derived(texts({ de, en }));

  /** What the game needs only comes when somebody opens the page. */
  async function load() {
    const board = await import('./GameBoard.svelte');
    await board.open();
    return board;
  }
</script>

<PageName name={t.play} isHidden />
<!-- Until it is clear whether there is a game, nobody knows whether a board comes. -->
<Loaded {load} failed={t.notLoaded} isCode>
  {#snippet waiting()}{/snippet}
  {#snippet failing(text, retry)}<Failure {text} {retry} />{/snippet}
  {#snippet children({ default: GameBoard })}
    <GameBoard />
  {/snippet}
</Loaded>
