<script lang="ts">
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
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
  <GreyButton command="ownMove" disabled={!choices?.ownMove} onclick={onownmove}>
    {t.ownMove}
  </GreyButton>
  <GreyButton command="hint" disabled={!choices?.hint} onclick={onhint}>{t.hint}</GreyButton>
  <GreyButton command="solution" disabled={!choices?.solution} onclick={onreveal}>
    {t.reveal}
  </GreyButton>
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .none {
    visibility: hidden;
  }

  /* Where they just fit, the words need the room more than their sides do. */
  @container (width < 21rem) or (26rem <= width < 34rem) {
    div {
      --side: 0.5rem;
      gap: 0.25rem;
    }
  }
</style>
