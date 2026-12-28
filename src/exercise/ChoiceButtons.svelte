<script lang="ts">
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import type { Choices } from './attempt';

  interface Props {
    /** What the player can ask for. Before the first wrong move that is nothing. */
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
  <button disabled={!choices?.ownMove} onclick={onownmove}>{t.ownMove}</button>
  <button disabled={!choices?.hint} onclick={onhint}>{t.hint}</button>
  <button disabled={!choices?.solution} onclick={onreveal}>{t.reveal}</button>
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
