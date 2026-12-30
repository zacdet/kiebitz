<!-- What the player can do at a halt, besides playing another move. All of it has its place from the
     start, also the best move, which they can only go on with once they have seen it. So no button ever
     moves, and that one is never where they have just clicked. -->
<script lang="ts">
  import de from '../i18n/de/halt';
  import en from '../i18n/en/halt';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import type { Halting } from './halting';
  import type { HaltChoice } from './playing';

  interface Props {
    halt: Halting;
    /** Whether a question is open. Enter must not answer it with a move. */
    isAsking: boolean;
    onchoose: (choice: HaltChoice) => void;
  }

  let { halt, isAsking, onchoose }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<GreyButton command="hint" disabled={!halt.choices.hint} onclick={() => onchoose('hint')}>
  {t.hint}
</GreyButton>
<GreyButton command="solution" disabled={!halt.choices.solution} onclick={() => onchoose('reveal')}>
  {t.reveal}
</GreyButton>
<div class="stay"><GreyButton onclick={() => onchoose('stay')}>{t.stay}</GreyButton></div>
<div class={{ main: true, none: halt.choices.solution }}>
  <MainButton disabled={isAsking} onclick={() => onchoose('playBest')}>{t.playBest}</MainButton>
</div>

<style>
  .none {
    visibility: hidden;
  }

  /* In a narrow place, the best move stands beside the way to it, and this below both of them. */
  .stay {
    order: 1;
    flex: 1 0 100%;
  }

  @container (width >= 32rem) {
    .stay {
      order: 0;
      flex: none;
    }

    .main {
      margin-left: auto;
    }
  }
</style>
