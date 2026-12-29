<script lang="ts">
  import { untrack, type ComponentProps } from 'svelte';
  import { engine } from '../engine';
  import { positionBefore, type PastBlunder } from '../game/blunders';
  import type { Attempt as Entry } from '../game/entry';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { language, texts } from '../i18n/language.svelte';
  import { Attempt } from './attempt';
  import AttemptBoard from './AttemptBoard.svelte';
  import { askInstead } from './instead';
  import { origin } from './origin';

  interface Props extends Pick<ComponentProps<typeof AttemptBoard>, 'notKept' | 'last' | 'onnext'> {
    /** What the player has done in a game. It never changes: another blunder needs another board. */
    blunder: PastBlunder;
    onresult: (attempt: Omit<Entry, 'kind' | 'round'>) => void;
  }

  let { blunder, onresult, ...more }: Props = $props();

  const t = $derived(texts({ de, en }));

  const begun = untrack(() => Attempt.atBlunder(blunder));
  const ask = untrack(() => askInstead(blunder, engine));
</script>

<AttemptBoard
  {begun}
  {ask}
  about={origin(blunder, new Date(), t, language.current)}
  onresult={({ solved, duration, wrongMove }) =>
    onresult({
      position: positionBefore(blunder),
      solved,
      duration,
      ...(wrongMove && { wrongMove: wrongMove.move }),
    })}
  {...more}
/>
