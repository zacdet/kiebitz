<script lang="ts">
  import { onDestroy } from 'svelte';
  import BlunderBoard from '../exercise/BlunderBoard.svelte';
  import type { Demo } from '../exercise/demo';
  import { openSupply } from '../exercise/load';
  import LoadedPuzzle from '../exercise/LoadedPuzzle.svelte';
  import PuzzleBoard from '../exercise/PuzzleBoard.svelte';
  import type { Attempt } from '../game/entry';
  import type { FromGames } from '../game/past-blunders';
  import { progress } from '../progress';
  import type { Recorded } from '../progress/progress';
  import { Recorder } from '../progress/recorder.svelte';
  import type { NewResult } from '../progress/result';
  import { counter } from './counter.svelte';
  import { following, type Round, type Step } from './round';

  interface Props {
    /** It never changes: another round needs another flow. If it has results already, it goes on. */
    round: Round;
    /** What it is about, if the player may know. */
    about?: string;
    /** An example of that. */
    demo?: Demo;
    /** Looks through the games of the player. Only for a round with blunders that come from there. */
    lookThrough?: () => Promise<FromGames>;
    /**
     * The last result is there, and the round has this many. The puzzle stays on the board until the
     * player goes on. If the player has left meanwhile, nobody is told, of this or of the end below:
     * they are on another page now.
     */
    onlast: (count: number) => void;
    /**
     * The round is over, and everything that can be kept is written. These are all results there
     * are, and what the games say by then.
     */
    onover: (results: Recorded[], fromGames?: FromGames) => void;
  }

  let { round, about, demo, lookThrough, onlast, onover }: Props = $props();

  const recorder = new Recorder();
  const supply = openSupply();

  /** All results so far, even those that could not be kept. */
  let results: NewResult[] | undefined;
  /** What the player has done in this round at blunders from their games. These are no results. */
  const atBlunders: Attempt[] = [];

  /** What is on the board. */
  let current = $state.raw<Step>();
  /** Whether nothing comes after it. */
  let last = $state(false);
  /** What comes after it. The search begins as soon as there is a result. */
  let next: Promise<Step | undefined> | undefined;
  /** How often the player has gone on. */
  let turn = $state(0);

  let left = false;
  onDestroy(() => (left = true));

  async function look() {
    // The test may have gone on in another window. Every other round belongs to this one alone, so
    // nobody has to wait there until the last result is written.
    if (!results || round.occasion.kind === 'test') results = await progress.resultsKeptOrNot();
    return following(round, results, supply, atBlunders);
  }

  /** Puts the next one on the board. If that fails, the player can have it tried again. */
  async function show() {
    const looking = next ?? look();
    next = undefined;
    current = await looking;
    if (!current) await end();
  }

  function record(result: NewResult) {
    results = [...results!, result];
    void recorder.record(result);
    lookAhead();
  }

  function recordAttempt(game: string, attempt: Attempt) {
    atBlunders.push(attempt);
    void recorder.recordAttempt(game, attempt);
    lookAhead();
  }

  /** What is on the board has its result, so something else can come. */
  function lookAhead() {
    const { place } = current!;
    if (place === round.length) {
      closeAfter(place);
      return;
    }
    // The player sees at once whether it was right. The search may take longer, after many years.
    next = drawn().then(look);
    // Whether it has failed matters only when the player goes on.
    next.then((step) => step ?? closeAfter(place)).catch(() => {});
  }

  function closeAfter(place: number) {
    last = true;
    if (!left) onlast(place);
  }

  async function goOn() {
    if (last) await end();
    else turn++;
  }

  /**
   * From now on, the page has to say the same whenever it is loaded again. So this waits until
   * everything is written, and gets what another window has added meanwhile.
   */
  async function end() {
    const [results, fromGames] = await Promise.all([progress.resultsKeptOrNot(), lookThrough?.()]);
    if (!left) onover(results, fromGames);
  }

  /** Waits until the browser has drawn everything that has changed by now. */
  const drawn = () =>
    new Promise<void>((done) => requestAnimationFrame(() => setTimeout(() => done())));

  // The player may leave while the puzzles are still loading, and then this never happens.
  $effect(() => {
    if (current) counter.current = { place: current.place, length: round.length };
    return () => (counter.current = undefined);
  });
</script>

{#key turn}
  <LoadedPuzzle load={show} isShort={round.occasion.kind === 'test'}>
    {#if current && 'blunder' in current}
      {const { blunder } = $derived(current)}
      <BlunderBoard
        {blunder}
        notKept={recorder.notKept}
        {last}
        onresult={(made) =>
          recordAttempt(blunder.game, { kind: 'attempt', round: round.occasion.round, ...made })}
        onnext={goOn}
      />
    {:else if current}
      <PuzzleBoard
        puzzle={current.puzzle}
        after={round.occasion.kind === 'test' ? 'solution' : 'search'}
        {about}
        {demo}
        practised={round.practised}
        notKept={recorder.notKept}
        {last}
        onresult={(made) => record({ ...round.occasion, ...made })}
        onnext={goOn}
      />
    {/if}
  </LoadedPuzzle>
{/key}
