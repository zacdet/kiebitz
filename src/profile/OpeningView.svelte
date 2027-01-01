<script lang="ts">
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import Board from '../board/Board.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import PageName from '../frame/PageName.svelte';
  import Games from '../game/Games.svelte';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/openings';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/openings';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import BoardAndList from '../parts/BoardAndList.svelte';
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
  {const { small, aside } = $derived(describeOpening(opening, t))}
  <BoardAndList>
    {#snippet board()}
      <Board
        {position}
        lastMove={opening.since.move}
        orientation={side}
        canMove={false}
        onmove={() => {}}
      />
    {/snippet}
    {#snippet tools()}
      <div class="about">
        <PageName name={openings.translate(opening.family, language.current)} back="profile" />
        <p>{t[side]}, {aside}</p>
        <p class="results">{small}</p>
        <!-- As long as some are missing, the numbers are too small. -->
        {#if missing === 'toCome'}{@render looking()}{:else}<p>{t.since}</p>{/if}
        {#if missing === 'unreadable'}{@render alert()}{/if}
      </div>
    {/snippet}
    {#snippet list()}<Games games={opening.games} />{/snippet}
  </BoardAndList>
{:else if missing === 'unreadable'}
  {@render alert()}
{:else if found.named && !missing}
  <div class="column"><p>{t.notHere}</p></div>
{:else}
  <BoardAndList>
    {#snippet board()}<EmptyBoard />{/snippet}
    {#snippet tools()}
      {#if missing}<div class="about">{@render looking()}</div>{/if}
    {/snippet}
    {#snippet list()}{/snippet}
  </BoardAndList>
{/if}

<style>
  .about :global(h1) {
    margin: 0;
    /* The longest names take two lines, and the list below is not to lose its room. */
    font-size: 1.25rem;
    line-height: 1.2;
  }

  p {
    margin: 0;
    font-size: var(--small);
    color: var(--quiet);
  }

  .results {
    color: inherit;
  }

  /* On a phone, a long name and everything that can be said about it still leave the list its room. */
  @container (width < 34rem) {
    .about :global(h1) {
      font-size: 1.0625rem;
      line-height: 1.15;
    }
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
