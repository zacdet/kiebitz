<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import { Recorder } from '../progress/recorder.svelte';
  import { openSupply } from './load';
  import LoadedPuzzle from './LoadedPuzzle.svelte';
  import { measuredAreas } from './puzzle';
  import PuzzleBoard from './PuzzleBoard.svelte';

  const t = $derived(texts({ de, en }));

  /** It outlasts the puzzle that caused a warning, so it has no place in `PuzzleBoard`. */
  const recorder = new Recorder();
  const supply = openSupply();

  let turn = $state(0);
  /** The puzzles that have been on the board. */
  const shown = new Set<string>();

  /**
   * From easy to hard in ten steps, then the same again. Every step is in the middle of a pack, so
   * there is no need for its neighbours. Chance decides which puzzle it is.
   */
  async function next() {
    const puzzle = await supply.closest({
      areas: Object.fromEntries(measuredAreas.map((area) => [area, 0])),
      rating: 750 + 200 * (turn % 10),
      fits: ({ id }) => !shown.has(id),
      draw: () => Math.random(),
    });
    if (!puzzle) throw new Error('There are no more puzzles');
    shown.add(puzzle.id);
    return puzzle;
  }
</script>

<PageName name={t.solve} back="practise" isHidden />
{#key turn}
  <LoadedPuzzle load={next}>
    {#snippet children(puzzle)}
      <PuzzleBoard
        {puzzle}
        after="search"
        notKept={recorder.notKept}
        onresult={(attempt) => recorder.record({ kind: 'free', ...attempt })}
        onnext={() => turn++}
      />
    {/snippet}
  </LoadedPuzzle>
{/key}
