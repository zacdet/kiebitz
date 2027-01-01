<script lang="ts">
  import { COLORS, type Color } from 'chessops/types';
  import { tick } from 'svelte';
  import GameRow from '../game/GameRow.svelte';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/openings';
  import deProfile from '../i18n/de/profile';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/openings';
  import enProfile from '../i18n/en/profile';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { beginClicks } from '../page';
  import Box from '../parts/Box.svelte';
  import { follow, type Listed } from './following.svelte';
  import { addressOf } from './own-openings';
  import { describeOpening } from './wording';

  interface Props extends Listed {
    /** What their openings are called */
    openings: Openings;
  }

  let { games, isAll, openings }: Props = $props();

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));
  const profileTexts = $derived(texts({ de: deProfile, en: enProfile }));

  const found = follow(
    () => ({ games, isAll }),
    () => openings,
  );
  const missing = $derived(found.named?.missing);

  /** So many of them are there from the start. */
  const FIRST = 5;

  /** Of which sides the player wants to see all openings. */
  let all = $state({ white: false, black: false });
  const lists = $state<Partial<Record<Color, HTMLElement>>>({});

  /** Shows the other openings of a side as well. The first of them comes to where the button was. */
  async function showAll(side: Color) {
    all[side] = true;
    beginClicks();
    await tick();
    // Without a mouse, one goes on from there.
    lists[side]?.querySelectorAll('a')[FIRST]?.focus();
  }
</script>

<!-- This comes first, because the numbers are too small until then. Something always stands here, so
     that nothing moves. If the app does not even know all games, the profile says so at its top. -->
{#if missing === 'toCome'}
  <p role="status" data-waits>{t.stillLooking}</p>
{:else if missing === 'unreadable' && isAll}
  <p role="alert">{gameTexts.notRead}</p>
{:else}
  <p data-waits={found.named ? undefined : ''}>{profileTexts.fromGames}</p>
{/if}
{#each COLORS as side (side)}
  {const own = $derived(found.named?.[side] ?? [])}
  {const isCut = $derived(own.length > FIRST && !all[side])}
  {#if own.length}
    <div bind:this={lists[side]}>
      <Box label={t[side]} aria-label={t[side]}>
        {#each isCut ? own.slice(0, FIRST) : own as opening, i (opening.family)}
          <li>
            <GameRow
              href={addressOf(side, opening)}
              name={openings.translate(opening.family, language.current)}
              {...describeOpening(opening, t)}
              isFirst={i === 0}
              isLast={!isCut && i === own.length - 1}
            />
          </li>
        {/each}
        {#if isCut}
          <li>
            <GameRow
              onclick={() => showAll(side)}
              name={t.showAll.replace('{n}', `${own.length}`)}
              isFirst={false}
              isLast
            />
          </li>
        {/if}
      </Box>
    </div>
  {/if}
{/each}

<style>
  div {
    margin-top: 0.875rem;
  }

  /* As in the profile, where the same sentence stands until this is there */
  p {
    margin: 0.125rem 0.875rem 0;
    font-size: var(--small);
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
