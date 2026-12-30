<script lang="ts">
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import type { Choices } from './attempt';

  interface Props {
    /** What the player can ask for. At first that is nothing. */
    choices: Choices | undefined;
    onownmove: () => void;
    onhint: () => void;
    onreveal: () => void;
  }

  let { choices, onownmove, onhint, onreveal }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<!-- The place is there from the start, and every button keeps its own. So nothing ever moves, and the
     second click of a double click never hits another one. -->
<div class={{ none: !choices }}>
  <button data-command="ownMove" aria-disabled={!choices?.ownMove} onclick={onownmove}>
    {t.ownMove}
  </button>
  <button data-command="hint" aria-disabled={!choices?.hint} onclick={onhint}>{t.hint}</button>
  <button data-command="solution" aria-disabled={!choices?.solution} onclick={onreveal}>
    {t.reveal}
  </button>
</div>

<style>
  div {
    display: flex;
    margin-left: -0.5rem;
  }

  .none {
    visibility: hidden;
  }

  button {
    min-height: 2.75rem;
    padding: 0 0.5rem;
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
    button[aria-disabled='true'],
    button[aria-disabled='true']:hover {
      color: GrayText;
    }
  }

  /* Where there is little room, every word has a line of its own. */
  @container (25rem <= width < 44rem) {
    div {
      margin-left: -0.375rem;
    }

    button {
      width: min-content;
      padding: 0 0.375rem;
      font-size: 0.875rem;
      line-height: 1.2;
    }
  }

  /* On a phone, they have a row of their own. */
  @container (width < 25rem) {
    div {
      flex-wrap: wrap;
      justify-content: space-between;
      margin-right: -0.5rem;
    }
  }
</style>
