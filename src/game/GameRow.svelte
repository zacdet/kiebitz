<!-- A game in a box, or anything else in such a list: what it is, something about it in small letters,
     and at the right what has come of it. Where it leads somewhere, all of it is the link, and an arrow
     says so. `LongList.svelte` knows it by its class. It looks like a `BoxRow`, but it can also stand in
     a long list, open what is below it, and refuse to do anything. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Where it leads, if anywhere */
    href?: string | undefined;
    /** What a click does if it leads nowhere, and whether what belongs to it is there */
    onclick?: (() => void) | undefined;
    expanded?: boolean;
    name: string;
    small?: string | undefined;
    aside?: string | number | undefined;
    /** Why nothing happens at the moment, if so. The place at the right says it. */
    refusal?: Snippet | undefined;
    /** Whether there is another row above it, or below it */
    isFirst: boolean;
    isLast: boolean;
  }

  let { href, onclick, expanded, name, small, aside, refusal, isFirst, isLast }: Props = $props();

  const its = $derived({ row: true, two: small, first: isFirst, last: isLast });
</script>

{#snippet all()}
  <span class="main">
    {#if small}<b>{name}</b> <small>{small}</small>{:else}{name}{/if}
  </span>
  <span class="end">
    {#if refusal}{@render refusal()}{:else if aside !== undefined}<span class="aside">
        {aside}
      </span>{/if}
    {#if href || onclick}
      <svg class={{ open: expanded }} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 4l8 8-8 8" />
      </svg>
    {/if}
  </span>
{/snippet}

{#if href}
  <!-- The keyboard can still choose it when nothing happens there, and stays there. -->
  <a
    href={refusal ? undefined : href}
    class={{ ...its, refused: refusal }}
    role={refusal ? 'link' : undefined}
    tabindex={refusal ? 0 : undefined}
    aria-disabled={refusal ? true : undefined}
  >
    {@render all()}
  </a>
{:else if onclick}
  <button {onclick} aria-expanded={expanded} class={its}>{@render all()}</button>
{:else}
  <div class={its}>{@render all()}</div>
{/if}

<style>
  /* The line above it ends where the text does. */
  .row {
    display: flex;
    /* With large letters, what is at the right gets a line of its own, so that the name has enough. */
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.75rem;
    box-sizing: border-box;
    width: 100%;
    min-height: 2.25rem;
    padding: 0.5rem 0.875rem;
    border-radius: 0;
    color: inherit;
    text-align: start;
    text-decoration: none;
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  .two {
    min-height: 3rem;
    padding-block: 0.4375rem;
  }

  .first {
    border-radius: 0.75rem 0.75rem 0 0;
    background-image: none;
  }

  .last {
    border-radius: 0 0 0.75rem 0.75rem;
  }

  .first.last {
    border-radius: 0.75rem;
  }

  a[href]:hover,
  button:hover:enabled {
    --quiet: var(--quiet-under-mouse);
    color: inherit;
    background-color: var(--press);
  }

  a[href]:active,
  button:active:enabled {
    --quiet: var(--ink);
    background-color: var(--down);
  }

  /* Nobody knows how long a name is. */
  .main {
    flex: 1 1 8rem;
    min-width: min-content;
    overflow-wrap: anywhere;
  }

  b {
    display: block;
    font-weight: 600;
  }

  small {
    display: block;
    font-size: var(--small);
    /* Otherwise, a line may begin with the comma of a date. */
    overflow-wrap: normal;
    color: var(--quiet);
  }

  /* The arrow never gets to a line without what stands before it. */
  .end {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-left: auto;
  }

  .aside {
    font-variant-numeric: tabular-nums;
    color: var(--quiet);
  }

  .refused .main {
    color: color-mix(in srgb, var(--ink) 35%, transparent);
  }

  svg {
    flex: none;
    width: 0.75rem;
    margin-right: -0.125rem;
    fill: none;
    stroke: var(--quiet);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .refused svg {
    opacity: 0.35;
  }

  .open {
    rotate: 90deg;
  }

  @media (pointer: coarse) {
    .row {
      min-height: 2.75rem;
    }

    .two {
      min-height: 3rem;
    }
  }

  @media (forced-colors: active) {
    .row:not(.first) {
      border-top: 1px solid;
    }

    .refused .main {
      color: GrayText;
    }
  }
</style>
