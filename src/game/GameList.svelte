<script lang="ts">
  import { onMount } from 'svelte';
  import { engine } from '../engine';
  import { describeDate } from '../i18n/date';
  import deElo from '../i18n/de/elo';
  import de from '../i18n/de/game';
  import enElo from '../i18n/en/elo';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import { describeCounting } from '../rating/elo-wording';
  import LongList from './LongList.svelte';
  import Row from './Row.svelte';
  import type { Summary } from './summary';
  import { describeEnd, describeOpponent, type RowLine } from './wording';

  const t = $derived(texts({ de, en }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));

  let games = $state.raw<Summary[]>();
  let notKept = $state(false);
  let notRead = $state(false);

  /** Has a new look at the games. Meanwhile, there may be more from another window. */
  async function refresh() {
    const list = await progress.games.list({ withHalts: true });
    games = list.games;
    notRead = !list.isAll;
    ({ notKept } = progress.games);
  }

  void refresh();

  // Many games take a lot of memory, and so does the engine. Nobody needs it here.
  onMount(() => engine.unload());

  const counting = $derived(describeCounting(games ?? [], eloTexts));
  const when = $derived(
    new Intl.DateTimeFormat(language.current, { dateStyle: 'medium', timeStyle: 'short' }),
  );

  /** Against whom it was and how it has ended, when and with what, and whether it counts. */
  function linesFor(game: Summary, note: string): RowLine[] {
    const { player, source } = game.beginning;
    const played = source
      ? source.date && describeDate(source.date, language.current)
      : when.format(game.time);
    return [
      [describeOpponent(game.beginning, t), describeEnd(game, t)],
      [played ?? '', t[player]],
      [note],
    ];
  }
</script>

<svelte:window onfocus={refresh} />

<div>
  <h2>{t.yourGames}</h2>
  <a href="#read-in">{t.readIn}</a>
</div>
{#if games}
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {#if notRead}<p role="alert">{t.notRead}</p>{/if}
  {#if games.length}
    <LongList items={games} key={({ id }) => id}>
      {#snippet row(game, i)}
        <Row href="#games/{game.id}" lines={linesFor(game, counting[i]!)} />
      {/snippet}
    </LongList>
  {:else if !notRead}
    <p>{t.noGames}</p>
  {/if}
{/if}

<style>
  /* With large letters, they stand below each other. */
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 1rem;
  }

  a {
    padding-block: 0.75rem;
    color: inherit;
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
