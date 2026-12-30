<script lang="ts">
  import { COLORS, type Color } from 'chessops/types';
  import { tick } from 'svelte';
  import Row from '../game/Row.svelte';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/openings';
  import deProfile from '../i18n/de/profile';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/openings';
  import enProfile from '../i18n/en/profile';
  import { language, texts } from '../i18n/language.svelte';
  import type { Openings } from '../openings/openings';
  import { beginClicks } from '../page';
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
  <p role="status">{t.stillLooking}</p>
{:else if missing === 'unreadable' && isAll}
  <p role="alert">{gameTexts.notRead}</p>
{:else}
  <p>{profileTexts.fromGames}</p>
{/if}
{#each COLORS as side (side)}
  {const own = $derived(found.named?.[side] ?? [])}
  {#if own.length}
    <h2 id={side}>{t[side]}</h2>
    <ul aria-labelledby={side} bind:this={lists[side]}>
      {#each all[side] ? own : own.slice(0, FIRST) as opening (opening.family)}
        {const name = $derived(openings.translate(opening.family, language.current))}
        <li>
          <Row href={addressOf(side, opening)} lines={describeOpening(name, opening, t)} />
        </li>
      {/each}
    </ul>
    {#if own.length > FIRST && !all[side]}
      <button onclick={() => showAll(side)}>{t.showAll.replace('{n}', `${own.length}`)}</button>
    {/if}
  {/if}
{/each}

<style>
  h2 {
    margin: 0.75rem 0 0;
    font-size: 1rem;
  }

  ul {
    padding: 0;
    margin: 0;
    list-style: none;
  }

  button {
    min-height: 2.75rem;
    padding: 0 0.5rem;
    margin-left: -0.5rem;
  }

  p {
    margin: 0;
    font-size: 0.875rem;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }
</style>
