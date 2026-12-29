<script lang="ts">
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import Board from '../board/Board.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import Games from '../game/Games.svelte';
  import Layout from '../game/Layout.svelte';
  import Row from '../game/Row.svelte';
  import type { Summary } from '../game/summary';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/openings';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/openings';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { progress } from '../progress';
  import { follow } from './following.svelte';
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

  let games = $state.raw<Summary[]>();
  let isAll = $state(true);

  /** Has a new look at the games. Meanwhile, there may be more from another window. */
  async function refresh() {
    ({ games, isAll } = await progress.games.list());
  }

  void refresh();

  const found = follow(
    () => games,
    () => openings,
  );
  /** Whether there are games that nobody can read at the moment. */
  const notRead = $derived(!isAll || found.named?.missing === 'unreadable');
  const isLooking = $derived(found.named?.missing === 'toCome');
  const shown = $derived(found.named && openingAt(part, found.named));
  const since = $derived(shown?.opening.since.position);
  const position = $derived(since && Chess.fromSetup(parseFen(since).unwrap()).unwrap());
</script>

<svelte:window onfocus={refresh} />

{#snippet alert()}<p role="alert">{gameTexts.notRead}</p>{/snippet}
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
      <h2>{openings.translate(opening.family, language.current)}</h2>
      <div class="list">
        <!-- Before the numbers, because they are too small until then -->
        {#if isLooking}<p role="status">{t.stillLooking}</p>{:else}<p>{t.since}</p>{/if}
        {#if notRead}{@render alert()}{/if}
        <Row lines={describeOpening(t[side], opening, t)} />
        <Games games={opening.games} />
      </div>
    {/snippet}
  </Layout>
{:else if found.named && !isLooking}
  {#if notRead}{@render alert()}{:else}<p>{t.notHere}</p>{/if}
{:else}
  <Layout>
    {#snippet board()}<EmptyBoard />{/snippet}
    {#snippet rest()}
      {#if isLooking}<p role="status">{t.stillLooking}</p>{/if}
    {/snippet}
  </Layout>
{/if}

<style>
  h2 {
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
