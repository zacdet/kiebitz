<script lang="ts">
  import de from '../i18n/de/halt';
  import en from '../i18n/en/halt';
  import { texts } from '../i18n/language.svelte';
  import type { Halting } from './halting';
  import type { HaltChoice } from './playing';

  interface Props {
    halt: Halting;
    onchoose: (choice: HaltChoice) => void;
  }

  let { halt, onchoose }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<!-- What the player can do at a halt, besides playing another move. The best move only becomes a
     button of its own once they have seen it, and never where they have just clicked. -->
<div>
  {#if halt.choices.solution}
    <button data-command="hint" aria-disabled={!halt.choices.hint} onclick={() => onchoose('hint')}>
      {t.hint}
    </button>
  {:else}
    <button onclick={() => onchoose('playBest')}>{t.playBest}</button>
  {/if}
  <button
    data-command="solution"
    aria-disabled={!halt.choices.solution}
    onclick={() => onchoose('reveal')}
  >
    {t.reveal}
  </button>
  <button onclick={() => onchoose('stay')}>{t.stay}</button>
</div>

<style>
  div {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 0.25rem;
  }

  button {
    min-height: 2.75rem;
    padding: 0.25rem;
    font-size: 0.875rem;
    line-height: 1.25;
    color: var(--ink);
    background: var(--press);
    white-space: normal;
  }

  /* It looks like any other button that does nothing at the moment. But most of the time the player
     has just pressed it, so it does not lose the focus. */
  button[aria-disabled='true'],
  button[aria-disabled='true']:hover {
    color: color-mix(in srgb, var(--quiet) 35%, transparent);
    background: none;
    cursor: default;
  }

  @media (forced-colors: active) {
    button {
      border: 1px solid;
    }

    button[aria-disabled='true'],
    button[aria-disabled='true']:hover {
      color: GrayText;
    }
  }
</style>
