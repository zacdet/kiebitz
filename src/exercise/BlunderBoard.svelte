<script lang="ts">
  import { untrack, type ComponentProps } from 'svelte';
  import { engine } from '../engine';
  import type { PastBlunder } from '../game/blunders';
  import type { Attempt as BlunderAttempt } from '../game/entry';
  import de from '../i18n/de/exercise';
  import deGame from '../i18n/de/game';
  import en from '../i18n/en/exercise';
  import enGame from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import { Attempt } from './attempt';
  import AttemptBoard from './AttemptBoard.svelte';
  import { askInstead } from './instead';
  import { origin } from './origin';

  interface Props extends Pick<ComponentProps<typeof AttemptBoard>, 'notKept' | 'last' | 'onnext'> {
    /** What the player has done in a game. It never changes: another blunder needs another board. */
    blunder: PastBlunder;
    onresult: (attempt: Omit<BlunderAttempt, 'kind' | 'round'>) => void;
  }

  let { blunder, onresult, ...more }: Props = $props();

  const t = $derived(
    texts({ de: { exercise: de, game: deGame }, en: { exercise: en, game: enGame } }),
  );

  const begun = untrack(() => Attempt.atBlunder(blunder));
  const ask = untrack(() => askInstead(blunder, engine));
</script>

<AttemptBoard
  {begun}
  {ask}
  about={origin(blunder, new Date(), t, language.current)}
  onresult={({ solved, duration, wrongMove }) =>
    onresult({
      position: blunder.position,
      solved,
      duration,
      ...(wrongMove && { wrongMove: wrongMove.move }),
    })}
  {...more}
/>
