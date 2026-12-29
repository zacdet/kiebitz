<script lang="ts">
  import { untrack, type ComponentProps } from 'svelte';
  import { engine } from '../engine';
  import type { AttemptMade } from '../progress/result';
  import { askAbout } from '../why/ask';
  import { Attempt, type AfterWrongMove } from './attempt';
  import AttemptBoard from './AttemptBoard.svelte';
  import type { Puzzle } from './puzzle';

  interface Props extends Omit<ComponentProps<typeof AttemptBoard>, 'begun' | 'ask' | 'onresult'> {
    /** It never changes: another puzzle needs another board. */
    puzzle: Puzzle;
    /** What comes after a wrong move. */
    after: AfterWrongMove;
    /** The themes that the player practises, if any. The app names these first. */
    practised?: readonly string[];
    onresult: (attempt: AttemptMade) => void;
  }

  let { puzzle, after, practised, onresult, ...more }: Props = $props();

  const begun = untrack(() => Attempt.at(puzzle, practised, after));
</script>

<AttemptBoard
  {begun}
  ask={(question, signal, tell) => askAbout(question, engine, signal, tell)}
  onresult={(made) => {
    const { id, rating, deviation, area } = puzzle;
    onresult({ puzzle: { id, rating, deviation, area }, ...made });
  }}
  {...more}
/>
