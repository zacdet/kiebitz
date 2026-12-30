<script lang="ts">
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import Board from '../board/Board.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import PageName from '../frame/PageName.svelte';
  import Games from '../game/Games.svelte';
  import Layout from '../game/Layout.svelte';
  import Row from '../game/Row.svelte';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/openings';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/openings';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { progress } from '../progress';
  import { follow, type Listed } from './following.svelte';
  import { openingAt } from './own-openings';
  import { describeOpening } from './wording';

  interface Props {
    /** The address of an opening, after its first slash */
    part: string;
    /** What the openings are called */
    openings: Openings;
  }

  let { part, openings }: Props = $props();

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));

  let list = $state.raw<Listed>();

  /** Has a new look at the games. Meanwhile, there may be more from another window. */
  async function refresh() {
    list = await progress.games.list();
  }

  void refresh();

  const found = follow(
    () => list,
    () => openings,
  );
  const missing = $derived(found.named?.missing);
  const shown = $derived(found.named && openingAt(part, found.named));
  const since = $derived(shown?.opening.since.position);
  const position = $derived(since && Chess.fromSetup(parseFen(since).unwrap()).unwrap());
</script>

<svelte:window onfocus={refresh} />

{#snippet alert()}<p role="alert">{gameTexts.notRead}</p>{/snippet}
{#snippet looking()}<p role="status">{t.stillLooking}</p>{/snippet}
{#if shown && position}
  {const { side, opening } = $derived(shown)}
  <Layout>
    {#snippet board()}
      <Board
        {position}
        lastMove={opening.since.move}
        orientation={side}
        canMove={false}
        onmove={() => {}}
      />
    {/snippet}
    {#snippet rest()}
      <div class="name">
        <PageName name={openings.translate(opening.family, language.current)} back="profile" />
      </div>
      <div class="list">
        <!-- Before the numbers, because they are too small until then -->
        {#if missing === 'toCome'}{@render looking()}{:else}<p>{t.since}</p>{/if}
        {#if missing === 'unreadable'}{@render alert()}{/if}
        <Row lines={describeOpening(t[side], opening, t)} />
        <Games games={opening.games} />
      </div>
    {/snippet}
  </Layout>
{:else if missing === 'unreadable'}
  {@render alert()}
{:else if found.named && !missing}
  <p>{t.notHere}</p>
{:else}
  <Layout>
    {#snippet board()}<EmptyBoard />{/snippet}
    {#snippet rest()}
      {#if missing}{@render looking()}{/if}
    {/snippet}
  </Layout>
{/if}

<style>
  .name :global(h1) {
    margin: 0;
    line-height: 1.2;
  }

  p {
    margin: 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }

  /* It scrolls on its own and never makes the page higher. */
  .list {
    position: relative;
    flex: 1;
    min-height: 7rem;
    padding: 0 0.5rem;
    margin: 0 -0.5rem;
    overflow-y: auto;
    container-type: size;
  }
</style>
