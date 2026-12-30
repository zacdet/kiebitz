<script lang="ts">
  import de from '../i18n/de/frame';
  import en from '../i18n/en/frame';
  import { language, languages, texts } from '../i18n/language.svelte';
  import { tabs, type Tab } from '../page';
  import RoundCounter from '../session/RoundCounter.svelte';

  interface Props {
    /** The one that the page belongs to */
    tab: Tab;
    back?: { address: string; name: string };
  }

  let { tab, back }: Props = $props();

  const t = $derived(texts({ de, en }));
  const other = $derived(language.current === 'de' ? 'en' : 'de');

  /** A house, a target, a pawn, a magnifying glass and bars. Only a narrow window has room for them. */
  const drawings: Record<Tab, string> = {
    start: 'M3.5 10.6 12 3.8l8.5 6.8V19a1.6 1.6 0 0 1-1.6 1.6H15v-6H9v6H5.1A1.6 1.6 0 0 1 3.5 19z',
    practise:
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zM12 11.9v.2',
    play: 'M12 3.2a3.7 3.7 0 0 1 2.3 6.6h2v2.3h-2.1c.3 2.7 1.3 4.3 3.4 5.7v3H6.4v-3c2.1-1.4 3.1-3 3.4-5.7H7.7V9.8h2A3.7 3.7 0 0 1 12 3.2z',
    analyse: 'M10.5 3.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15.6 15.6 21 21',
    profile: 'M5 20v-6M12 20V4M19 20v-9.5',
  };
</script>

<header>
  <div>
    {#if back}
      <a class="back" href={back.address} aria-label={t.backTo.replace('{page}', back.name)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </a>
    {/if}
  </div>
  <nav aria-label={t.tabs}>
    {#each Object.entries(tabs) as [name, address] (name)}
      {const label = $derived(t[name as Tab])}
      <a href={address} aria-current={name === tab ? 'page' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={drawings[name as Tab]} /></svg>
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
     not of this. Only one that somebody drags is. The tabs keep their place, whatever there is
     beside them. */
  header {
    position: sticky;
    z-index: 10;
    top: 0;
    display: grid;
    grid-template-columns: minmax(2.75rem, 1fr) auto minmax(8.75rem, 1fr);
    align-items: center;
    height: var(--header);
    padding: 0 1rem;
    font-size: 0.8125rem;
    background: var(--ground);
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
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--fill);
  }

  .back svg {
    width: 1.125rem;
    margin-left: -0.125rem;
  }

  .back:hover {
    background: var(--press);
  }

  nav {
    display: flex;
    padding: 0.125rem;
    border-radius: 1rem;
    background: var(--fill);
  }

  /* The wider the window, the more room there is around the names. */
  nav a {
    padding: 0 clamp(0.375rem, 5vw - 1.5rem, 0.9375rem);
    border-radius: 0.875rem;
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

  nav [aria-current] {
    font-weight: 600;
    background: var(--chosen);
    box-shadow: 0 0 2px rgb(0 0 0 / 20%);
  }

  .end {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.5rem;
    white-space: nowrap;
    color: var(--quiet);
  }

  button {
    min-height: 2rem;
    padding: 0 0.5rem;
    margin-right: -0.5rem;
  }

  /* In a narrow window, the tabs are at the bottom, where they have the whole width. */
  @media (width < 35rem) {
    header {
      grid-template-columns: 1fr auto;
      padding: 0 0.5rem;
    }

    nav {
      position: fixed;
      inset: auto 0 0;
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
      padding: 0;
      border-radius: 0;
      font-size: 0.6875rem;
      line-height: 1rem;
    }

    nav svg {
      display: block;
    }

    nav [aria-current] {
      color: var(--ink);
      background: none;
      box-shadow: none;
    }
  }
</style>
