<!-- Before a game: against whom and with which colour, and the latest games. There is no board yet. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { dateWriter } from '../i18n/date';
  import deElo from '../i18n/de/elo';
  import de from '../i18n/de/game';
  import deHalt from '../i18n/de/halt';
  import enElo from '../i18n/en/elo';
  import en from '../i18n/en/game';
  import enHalt from '../i18n/en/halt';
  import { language, texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import Choice from '../parts/Choice.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import type { Choice as Chosen } from './begin';
  import GameRow from './GameRow.svelte';
  import { opponents } from './opponents';
  import type { Summary } from './summary';
  import { describeOpponents, rowOf } from './wording';

  interface Props {
    /** The one who suits the player */
    suitable: number;
    opponent: number;
    colour: Chosen['colour'];
    /** All games, the latest first, once the app has read them, and whether some are missing */
    games: readonly Summary[] | undefined;
    notRead: boolean;
    /** Whether nothing can be kept at the moment */
    notKept: boolean;
    onbegin: (halts: boolean) => void;
  }

  let {
    suitable,
    opponent = $bindable(),
    colour = $bindable(),
    games,
    notRead,
    notKept,
    onbegin,
  }: Props = $props();

  /** So many of the latest games are here. */
  const LATEST = 5;

  const t = $derived(texts({ de, en }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));
  const haltTexts = $derived(texts({ de: deHalt, en: enHalt }));
  const writeDate = $derived(dateWriter(language.current));

  const colours = $derived(
    (['white', 'black', 'random'] as const).map((value) => ({ value, label: t[value] })),
  );
  const numbers = $derived(
    opponents.map((_, i) => ({
      value: i + 1,
      label: `${i + 1}`,
      name: `${t.opponent} ${i + 1}`,
    })),
  );

  const latest = $derived(games?.slice(0, LATEST) ?? []);
  /** If they come later than the page, their places are there already, and they stay. */
  const places = untrack(() => (games ? 0 : LATEST));
</script>

{#snippet warning()}<span role="alert">{t.notKept}</span>{/snippet}

<div class="look">
  <Box label={t.newGame}>
    <li>
      <div>
        {t.opponent}
        <small>{describeOpponents(suitable, t, eloTexts)}</small>
      </div>
      <div class="choice numbers">
        <Choice
          name={t.opponent}
          options={numbers}
          value={opponent}
          onchoose={(chosen) => (opponent = chosen)}
        />
      </div>
    </li>
    <li>
      <div>{t.colour}</div>
      <div class="choice">
        <Choice
          name={t.colour}
          options={colours}
          value={colour}
          onchoose={(chosen) => (colour = chosen)}
        />
      </div>
    </li>
  </Box>
  <!-- None of them is the one that a player would take without thinking. -->
  <div class="starts">
    <MainButton onclick={() => onbegin(false)}>{haltTexts.normal}</MainButton>
    <MainButton onclick={() => onbegin(true)}>{haltTexts.halting}</MainButton>
  </div>
  <Box label={t.yourGames}>
    {#each latest as game, i (game.id)}
      <li class="game">
        <GameRow
          href="#games/{game.id}"
          {...rowOf(game, t, writeDate)}
          isFirst={i === 0}
          isLast={false}
        />
      </li>
    {/each}
    {#each { length: Math.max(0, places - latest.length) } as _}<li class="place"></li>{/each}
    <li class="game">
      <GameRow
        href="#games"
        name={t.allGames}
        aside={notRead ? undefined : games?.length}
        isFirst={!places && latest.length === 0}
        isLast={false}
      />
    </li>
    <li class="game">
      <GameRow
        href="#read-in"
        name="{t.readIn} …"
        refusal={notKept ? warning : undefined}
        isFirst={false}
        isLast
      />
    </li>
  </Box>
  <!-- Whenever it comes, nothing moves below the box. -->
  {#if notRead}<p role="alert">{t.notRead}</p>{/if}
</div>

<style>
  /* As wide as the list of exercises */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
  }

  li:not(.game, .place) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem 1rem;
    padding: 0.5625rem 0.875rem;
  }

  li:not(.game, .place) + li {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  /* Both of them are equally wide, and with too little room, they stand below their names. */
  .choice {
    flex: 0 1 20rem;
  }

  @container (width < 34rem) {
    .choice {
      flex-basis: 100%;
    }
  }

  /* With a finger, eight in a line would not have enough room on a phone. */
  @media (pointer: coarse) {
    @container (width < 26rem) {
      .numbers {
        --share: 22%;
      }
    }
  }

  small {
    display: block;
    font-size: var(--small);
    color: var(--quiet);
  }

  .starts {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 0.875rem;
  }

  .place {
    height: 3rem;
  }

  /* As far below the box as a note of its own would be */
  p {
    margin: 0.4375rem 0.875rem 0;
  }

  [role='alert'] {
    color: var(--wrong);
  }

  @media (forced-colors: active) {
    li:not(.game, .place) + li {
      border-top: 1px solid;
    }
  }
</style>
