<script lang="ts">
  import { onDestroy } from 'svelte';
  import Loaded from '../exercise/Loaded.svelte';
  import type { Puzzle } from '../exercise/puzzle';
  import PuzzleBoard from '../exercise/PuzzleBoard.svelte';
  import { progress } from '../progress';
  import { Recorder } from '../progress/recorder.svelte';
  import type { AttemptMade, NewResult } from '../progress/result';
  import { counter } from './counter.svelte';
  import { following, type Round, type Step } from './round';

  interface Props {
    /** It never changes: another round needs another flow. If it has results already, it goes on. */
    round: Round;
    load: () => Promise<Puzzle[]>;
    /**
     * The last result is there, and the round has this many. The puzzle stays on the board until the
     * player goes on.
     */
    onlast: (count: number) => void;
    /**
     * The round is over, and everything that can be kept is written. These are all results there
     * are. If the player has left by then, nobody is told: they are on another page now.
     */
    onover: (results: NewResult[]) => void;
  }

  let { round, load, onlast, onover }: Props = $props();

  const recorder = new Recorder();

  /** All results so far, even those that could not be kept. */
  let results: NewResult[] = [];
  let puzzles: Puzzle[] = [];

  /** What is on the board. It stays there until the player goes on. */
  let current = $state.raw<Step>();
  /** What comes after it, as soon as there is a result. Nothing, if the round is over then. */
  let next = $state.raw<Step>();

  let left = false;
  onDestroy(() => (left = true));

  async function start() {
    [results, puzzles] = await Promise.all([progress.resultsKeptOrNot(), load()]);
    current = following(round, results, puzzles);
    if (!current) end(results);
  }

  function record(attempt: AttemptMade) {
    const result = { ...round.occasion, ...attempt };
    results = [...results, result];
    next = following(round, results, puzzles);
    void recorder.record(result);
    if (!next) onlast(current!.place);
  }

  async function goOn() {
    if (next) {
      current = next;
      return;
    }
    // From now on, the page has to say the same whenever it is loaded again. So this waits until
    // everything is written, and gets what another window has added meanwhile.
    end(await progress.resultsKeptOrNot());
  }

  function end(results: NewResult[]) {
    if (!left) onover(results);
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
