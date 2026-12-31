<!-- A row in a box. Where it leads somewhere, all of it is the link, and an arrow says so. Where it does
     something, all of it is the button, with an arrow only if that leads somewhere as well. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Command } from '../progress/mac-shell';

  interface Props {
    href?: string | undefined;
    /** What it does, if it leads nowhere */
    onclick?: (() => void) | undefined;
    /** For a button that leads on, such as the answer to a question */
    leadsOn?: boolean;
    /** For a button that stays pressed until the next click: whether it is */
    pressed?: boolean | undefined;
    /** Where the menu of the Mac app has it as well, what it is called there */
    command?: Command | undefined;
    /** What it says in small letters below its name */
    small?: string | undefined;
    /**
     * How many of what wait there, in colour. As long as nobody knows, or if there are none, the
     * number and the arrow only keep their place, so nothing moves when they come.
     */
    count?: { number: number | undefined; of: string } | undefined;
    /** Its name, if it is not only that */
    children: Snippet;
  }

  let {
    href,
    onclick,
    leadsOn = !!href,
    pressed,
    command,
    small,
    count,
    children,
  }: Props = $props();
</script>

{#snippet all()}
  {#if small}
    <span class="main"><b>{@render children()}</b> <small>{small}</small></span>
  {:else}
    <span class="main">{@render children()}</span>
  {/if}
  {#if count}
    <span class={{ count: true, waits: !count.number }}>
      <span class="hidden">{count.of}:</span>
      {count.number}
    </span>
  {/if}
  {#if leadsOn || count}
    <svg class={{ waits: !leadsOn }} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4l8 8-8 8" />
    </svg>
  {/if}
{/snippet}

<li>
  {#if href}
    <a {href} class={['row', { two: small }]}>{@render all()}</a>
  {:else if onclick}
    <button class={['row', { two: small }]} data-command={command} aria-pressed={pressed} {onclick}>
      {@render all()}
    </button>
  {:else}
    <div class={['row', { two: small }]}>{@render all()}</div>
  {/if}
</li>

<style>
  /* The line between two rows ends where their text does. */
  li:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    box-sizing: border-box;
    min-height: 2.25rem;
    /* A long name takes two lines in a narrow window. */
    padding: 0.5rem 0.875rem;
    color: inherit;
    text-decoration: none;
  }

  .two {
    min-height: 3rem;
    padding-block: 0.5625rem;
  }

  button {
    width: 100%;
    border-radius: 0;
    line-height: inherit;
    text-align: left;
  }

  li:first-child .row {
    border-radius: 0.75rem 0.75rem 0 0;
  }

  li:last-child .row {
    border-radius: 0 0 0.75rem 0.75rem;
  }

  li:only-child .row {
    border-radius: 0.75rem;
  }

  a:hover,
  button:hover:enabled {
    --quiet: var(--quiet-under-mouse);
    background: var(--press);
  }

  a:active,
  button:active:enabled {
    --quiet: var(--ink);
    background: var(--down);
  }

  [aria-pressed='true'],
  [aria-pressed='true']:is(:hover, :active):enabled {
    font-weight: 600;
    background: var(--down);
  }

  .main {
    flex: 1;
    min-width: 0;
  }

  b {
    display: block;
    font-weight: 600;
  }

  small {
    display: block;
    font-size: var(--small);
    color: var(--quiet);
  }

  .count {
    box-sizing: border-box;
    min-width: 1.375rem;
    padding: 0 0.4375rem;
    border-radius: 99rem;
    font-size: var(--small);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.375rem;
    text-align: center;
    color: var(--on-accent);
    background: var(--accent);
  }

  .waits {
    visibility: hidden;
  }

  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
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

  @media (pointer: coarse) {
    .row {
      min-height: 2.75rem;
    }

    .two {
      min-height: 3rem;
      padding-block: 0.5625rem;
    }
  }

  @media (forced-colors: active) {
    li:not(:first-child) {
      border-top: 1px solid;
    }

    /* As with the tabs */
    [aria-pressed='true'],
    [aria-pressed='true']:is(:hover, :active):enabled {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }

    .count {
      border: 1px solid;
    }
  }
</style>
