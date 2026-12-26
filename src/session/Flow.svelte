<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import type { Puzzle } from '../exercise/puzzle';
  import PuzzleBoard from '../exercise/PuzzleBoard.svelte';
  import { progress } from '../progress';
  import { Recorder } from '../progress/recorder.svelte';
  import type { AttemptMade, NewResult } from '../progress/result';
  import { counter } from './Counter.svelte';
  import type { Round } from './round';
  import { isFrom } from './rounds';

  interface Props {
    /** It never changes: another round needs another flow. If it has results already, it goes on. */
    round: Round;
    load: () => Promise<Puzzle[]>;
    /** The round is over, and everything is written. These are all results there are. */
    onover: (results: NewResult[]) => void;
  }

  let { round, load, onover }: Props = $props();

  const recorder = new Recorder();

  /** All results so far. Those of this round are here even if they cannot be kept. */
  let results: NewResult[] = [];
  let puzzles: Puzzle[] = [];

  /** What is on the board. It stays there until the player goes on. */
  let current = $state.raw<ReturnType<typeof following>>();
  /** What comes after it, as soon as there is a result. Nothing, if the round is over then. */
  let next = $state.raw<typeof current>();
  let written: Promise<void> | undefined;

  function following() {
    const place = results.filter(isFrom(round.occasion.round)).length + 1;
    const puzzle = place <= round.length ? round.next(results, puzzles) : undefined;
    return puzzle && { puzzle, place };
  }

  async function start() {
    [results, puzzles] = await Promise.all([progress.results().catch(() => []), load()]);
    show(following());
  }

  function show(step: typeof current) {
    current = step;
    if (!step) onover(results);
  }

  function record(attempt: AttemptMade) {
    const result = { ...round.occasion, ...attempt };
    results = [...results, result];
    next = following();
    written = recorder.record(result);
  }

  async function goOn() {
    // Whoever loads the page again after the round has to find all of it.
    if (!next) await written;
    show(next);
  }

  // The player may leave while the puzzles are still loading, and then this never happens.
  $effect(() => {
    if (current) counter.current = { place: current.place, length: round.length };
    return () => (counter.current = undefined);
  });
</script>

<Loaded load={start}>
  {#if current}
    {#key current}
      <PuzzleBoard
        puzzle={current.puzzle}
        notKept={recorder.notKept}
        last={!next}
        onresult={record}
        onnext={goOn}
      />
    {/key}
  {/if}
</Loaded>
