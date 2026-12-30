<!-- The outcome of every round, and what comes instead of one if there is nothing to play: how it went,
     and where to go from here. The start page knows what is next. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';

  interface Props {
    /** How many of its puzzles are solved. Without a round, the title is up to what is in here. */
    done?: { solved: number; count: number };
    /** Whether there are results that could not be kept. */
    notKept?: boolean;
    /** What the round has led to */
    children: Snippet;
    /** Begins another round of the same kind, if there is one. */
    onagain?: (() => void) | undefined;
    /** Another page the player may want to see first. */
    elsewhere: { address: string; name: string };
  }

  let { done, notKept = false, children, onagain, elsewhere }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<div class="look">
  {#if done}<h2>{done.solved} {t.of} {done.count} {t.solved}</h2>{/if}
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {@render children()}
  <div class="onward">
    <GreyButton href={elsewhere.address}>{elsewhere.name}</GreyButton>
    {#if onagain}<GreyButton onclick={onagain}>{t.again}</GreyButton>{/if}
    <MainButton href="#start">{t.onward}</MainButton>
  </div>
</div>

<style>
  /* As wide as the list of exercises. What is in here can go by this width. */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
    container-type: inline-size;
  }

  .look :global(:is(h1, h2)) {
    font-size: 1.375rem;
  }

  /* The first box belongs to the title. */
  .look :global(h2 + section) {
    margin-top: 0.875rem;
  }

  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  /* The main button is at the end, and where there is too little room, it goes to a line of its own. */
  .onward {
    --side: min(0.75rem, 4vw);
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem 0.375rem;
    margin-top: 1.25rem;
  }
</style>
