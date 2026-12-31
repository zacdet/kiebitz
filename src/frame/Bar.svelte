<!-- What stands around every page: the tabs, the way back, and at the right how far a round has got. In
     a narrow window, the tabs are at the bottom. -->
<script lang="ts">
  import de from '../i18n/de/frame';
  import en from '../i18n/en/frame';
  import { language, languages, texts } from '../i18n/language.svelte';
  import { tabs, type Tab } from '../page';
  import { isWebsite } from '../platform';
  import RoundCounter from '../session/RoundCounter.svelte';
  import { describePage } from './describe';
  import { latest } from './PageName.svelte';

  interface Props {
    /** The one that the page belongs to, as soon as it is clear which page comes. */
    tab: Tab | undefined;
  }

  let { tab }: Props = $props();

  const t = $derived(texts({ de, en }));
  const other = $derived(language.current === 'de' ? 'en' : 'de');

  const page = $derived(latest());
  const isFirst = $derived(page?.isFirst ?? !page?.back);
  const back = $derived.by(() => {
    if (typeof page?.back !== 'string') return page?.back;
    return { name: t[page.back], address: tabs[page.back] };
  });
  const backTo = $derived(back && t.backTo.replace('{page}', back.name));

  let header: HTMLElement;

  // The Mac app wants to know about every change, for its window and its menu.
  $effect(() => {
    if (!isWebsite) return describePage(header, page?.name, tab);
  });

  /** A double click is one step back. The second one would already be on the arrow of the next page. */
  function goBack(event: MouseEvent) {
    if (event.detail === 2) event.preventDefault();
    else if (back && 'go' in back) back.go();
  }

  const arrow = 'M15 5l-7 7 7 7';
  /** A house, a target, a pawn, a magnifying glass and bars. Only a narrow window has room for them. */
  const drawings: Record<Tab, string> = {
    start: 'M3.5 10.6 12 3.8l8.5 6.8V19a1.6 1.6 0 0 1-1.6 1.6H15v-6H9v6H5.1A1.6 1.6 0 0 1 3.5 19z',
    practise:
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zM12 11.9v.2',
    play: 'M12 3.2a3.7 3.7 0 0 1 2.3 6.6h2v2.3h-2.1c.3 2.7 1.3 4.3 3.4 5.7v3H6.4v-3c2.1-1.4 3.1-3 3.4-5.7H7.7V9.8h2A3.7 3.7 0 0 1 12 3.2z',
    analyse: 'M10.5 3.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15.6 15.6 21 21',
    profile: 'M5 20v-6M12 20V4M19 20v-9.5',
  };

  /**
   * Whoever is on the first page of a tab already stays there with all that they have done, although
   * its address may be another one, as with a position to analyse. With one of these keys, a browser
   * opens the page somewhere else, but the Mac app only has this window.
   */
  function stayIfThere(name: Tab, event: MouseEvent) {
    const isElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (name !== tab || (isWebsite && isElsewhere)) return;
    if (!isFirst && !page?.toFirst) return;
    event.preventDefault();
    if (!isFirst) page?.toFirst?.();
  }
</script>

{#snippet drawing(path: string)}
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
{/snippet}

<header bind:this={header}>
  {#if back && 'address' in back}
    <a class="back" data-command="back" href={back.address} onclick={goBack} aria-label={backTo}>
      {@render drawing(arrow)}
    </a>
  {:else if back}
    <button class="back" data-command="back" onclick={goBack} aria-label={backTo}>
      {@render drawing(arrow)}
    </button>
  {/if}
  <nav aria-label={t.tabs}>
    {#each Object.entries(tabs) as [name, address] (name)}
      {const label = $derived(t[name as Tab])}
      <a
        href={address}
        data-command={name}
        aria-current={name === tab ? (isFirst ? 'page' : 'true') : undefined}
        onclick={(event) => stayIfThere(name as Tab, event)}
      >
        {@render drawing(drawings[name as Tab])}
        <span data-name={label}>{label}</span>
      </a>
    {/each}
  </nav>
  <div class="end">
    <RoundCounter />
    <button lang={other} onclick={() => (language.current = other)}>{languages[other]}</button>
  </div>
</header>

<style>
  /* It stays at the top while the page scrolls. Pieces that glide are in front of all others, but
     not of this. Only one that somebody drags is. */
  header {
    position: sticky;
    z-index: 10;
    top: 0;
    display: flex;
    align-items: center;
    height: var(--header);
    padding: 0 1rem;
    font-size: 0.8125rem;
    background: var(--ground);
  }

  /* What is in the bar is always in sight, but because of the `scroll-padding` in app.css, a browser
     takes it for covered. As if it stood below the bar, the page stays where it is when the keyboard
     gets there. */
  a,
  button {
    scroll-margin: calc(-1 * var(--header)) 0 var(--header);
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  svg {
    display: block;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .back {
    --size: min(2rem, var(--header));
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: var(--size);
    height: var(--size);
    padding: 0;
    border-radius: 50%;
    color: inherit;
    background: var(--fill);
  }

  .back svg {
    width: min(1.125rem, 56%);
    margin-left: -6%;
  }

  /* They stand in the middle of the window, or as far to the left of it as the counter and the
     language need. Nothing moves them, neither what is beside them nor a scroll bar that takes some
     of the width from a long page. */
  nav {
    position: absolute;
    top: 50%;
    left: 50vw;
    translate: min(-50%, 50vw - 10.75rem - 100%) -50%;
    display: flex;
    padding: 0.125rem;
    border-radius: 99rem;
    background: var(--fill);
  }

  /* The wider the window, the more room there is around the names. */
  nav a {
    padding: 0 clamp(0.375rem, 5vw - 1.5rem, 0.9375rem);
    border-radius: 99rem;
    line-height: 1.75rem;
    text-align: center;
    white-space: nowrap;
  }

  nav svg {
    display: none;
    width: 1.375rem;
    margin: 0 auto;
  }

  /* The name of the current one is bold. All of them have the room for that from the start, so
     nothing moves. */
  nav span::after {
    content: attr(data-name);
    display: block;
    height: 0;
    font-weight: 600;
    visibility: hidden;
  }

  .back:hover,
  nav a:hover {
    color: var(--ink);
    background: var(--press);
  }

  .back:active,
  nav a:active,
  .end button:active {
    color: var(--ink);
    background: var(--down);
  }

  nav [aria-current],
  nav [aria-current]:hover {
    font-weight: 600;
    background: var(--chosen);
    box-shadow: 0 0 2px rgb(0 0 0 / 20%);
  }

  .end {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: auto;
    white-space: nowrap;
    color: var(--quiet);
  }

  .end button {
    min-height: min(2rem, var(--header));
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }

  /* In the Mac app, it is the title bar of the window as well. The buttons of the window are at its left
     end, but not in full screen. However large the letters are, those stay as they are. */
  :global(:root[data-window]:not([data-window~='full'])) header {
    padding-left: 92px;
  }

  /* When somebody works in another window, all of it is paler, as in every other app. */
  :global(:root[data-window~='behind']) :is(.back, nav a, nav [aria-current]) {
    color: var(--behind);
  }

  :global(:root[data-window~='behind']) nav [aria-current] {
    background: light-dark(rgb(255 255 255 / 50%), rgb(255 255 255 / 10%));
    box-shadow: none;
  }

  @media (pointer: coarse) {
    .back {
      --size: min(2.75rem, var(--header));
    }

    nav a {
      box-sizing: border-box;
      min-width: 2.75rem;
      line-height: 2.75rem;
    }

    .end button {
      min-height: min(2.75rem, var(--header));
    }
  }

  /* In a narrow window, the tabs are at the bottom, where they have the whole width. */
  @media (width < 35rem) {
    header {
      padding: 0 0.5rem;
    }

    :global(:root[data-window]:not([data-window~='full'])) header {
      padding-left: 84px;
    }

    nav {
      position: fixed;
      inset: auto auto 0 0;
      translate: none;
      width: 100vw;
      height: var(--tabs);
      padding: 0;
      border-radius: 0;
      color: var(--quiet);
      background: var(--box);
      box-shadow: 0 -1px var(--line);
      container-type: inline-size;
    }

    nav a {
      display: grid;
      flex: 1;
      align-content: center;
      min-width: 0;
      padding: 0;
      border-radius: 0;
      font-size: 0.6875rem;
      line-height: 1rem;
    }

    nav svg {
      display: block;
      width: min(1.375rem, 10vw);
    }

    nav [aria-current],
    nav [aria-current]:hover {
      color: var(--ink);
      background: none;
      box-shadow: none;
    }

    :global(:root[data-window~='behind']) nav [aria-current] {
      background: none;
    }

    /* With very large letters, only the drawings have room. A screen reader still says the names. */
    @container (width < 19.5rem) {
      nav span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  }

  /* As on the analysis board, where it says why */
  @media (forced-colors: active) {
    .back {
      border: 1px solid;
    }

    nav {
      outline: 1px solid;
    }

    nav [aria-current],
    nav [aria-current]:hover {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
